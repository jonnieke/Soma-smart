import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  Loader2,
  Mic,
  MicOff,
  MonitorUp,
  Music,
  PhoneOff,
  Radio,
  RefreshCw,
  Server,
  Video,
  VideoOff,
  Wifi,
} from 'lucide-react';
import {
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type LocalVideoTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import {
  getAudioCapturePreset,
  requestJoinToken,
  type JoinTokenResponse,
} from '../../services/liveClassService';

interface TileEntry {
  identity: string;
  name: string;
  isLocal: boolean;
  isSpeaking: boolean;
  videoTrack: Track | null;
  audioTrack: Track | null;
}

const MediaTile: React.FC<{ tile: TileEntry; compact?: boolean }> = ({ tile, compact }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    const track = tile.videoTrack;
    if (!el || !track) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [tile.videoTrack]);

  useEffect(() => {
    const el = audioRef.current;
    const track = tile.audioTrack;
    if (!el || !track || tile.isLocal) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [tile.audioTrack, tile.isLocal]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-slate-900 ${
        tile.isSpeaking ? 'border-emerald-400 ring-2 ring-emerald-400/50' : 'border-slate-700'
      } ${compact ? 'aspect-video' : 'aspect-video w-full'}`}
    >
      {tile.videoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={tile.isLocal}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-slate-800 text-slate-300">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600/30 text-xl font-black text-indigo-200">
            {tile.name.slice(0, 1).toUpperCase()}
          </div>
          <p className="mt-2 text-xs font-semibold text-slate-400">Camera off / Audio mode</p>
        </div>
      )}
      {!tile.isLocal && <audio ref={audioRef} autoPlay />}
      <div className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">
        <span>{tile.name}</span>
        {tile.isLocal && <span className="text-emerald-300">(You)</span>}
      </div>
    </div>
  );
};

export const LiveClassroomRoomPage: React.FC = () => {
  const { programId } = useParams<{ programId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const accessCode = searchParams.get('code') || '';
  const enrollmentId = searchParams.get('enrollment') || '';
  const requestedRole = (searchParams.get('role') || 'student') as
    | 'teacher'
    | 'student'
    | 'parent_observer';

  const [state, setState] = useState<'loading' | 'connecting' | 'connected' | 'fallback' | 'pending' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [joinInfo, setJoinInfo] = useState<JoinTokenResponse | null>(null);
  const [tiles, setTiles] = useState<TileEntry[]>([]);

  const [micEnabled, setMicEnabled] = useState(requestedRole !== 'parent_observer');
  const [camEnabled, setCamEnabled] = useState(requestedRole === 'teacher');
  const [audioOnlyMode, setAudioOnlyMode] = useState(false);
  const [musicMode, setMusicMode] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const roomRef = useRef<Room | null>(null);

  const syncTiles = useCallback((room: Room) => {
    const next: TileEntry[] = [];

    const localVideoPub = Array.from(room.localParticipant.videoTrackPublications.values()).find(
      (pub) => pub.track && !pub.isMuted
    );
    next.push({
      identity: room.localParticipant.identity || 'local',
      name: room.localParticipant.name || 'You',
      isLocal: true,
      isSpeaking: room.localParticipant.isSpeaking,
      videoTrack: localVideoPub?.track || null,
      audioTrack: null,
    });

    room.remoteParticipants.forEach((participant: RemoteParticipant) => {
      const videoPub = Array.from(participant.videoTrackPublications.values()).find(
        (pub) => pub.track && pub.isSubscribed && !pub.isMuted
      );
      const audioPub = Array.from(participant.audioTrackPublications.values()).find(
        (pub) => pub.track && pub.isSubscribed
      );
      next.push({
        identity: participant.identity,
        name: participant.name || participant.identity,
        isLocal: false,
        isSpeaking: participant.isSpeaking,
        videoTrack: videoPub?.track || null,
        audioTrack: audioPub?.track || null,
      });
    });

    setTiles(next);
  }, []);

  useEffect(() => {
    if (!programId) {
      setState('error');
      setErrorMessage('Missing live class ID.');
      return;
    }

    let cancelled = false;
    let activeRoom: Room | null = null;

    const start = async () => {
      setState('loading');
      try {
        const response = await requestJoinToken({
          programId,
          accessCode: accessCode || undefined,
          enrollmentId: enrollmentId || undefined,
          role: requestedRole,
        });

        if (cancelled) return;
        setJoinInfo(response);
        setMusicMode(Boolean(response.musicAudioMode));

        if (response.mode === 'EXTERNAL_FALLBACK') {
          setState('fallback');
          return;
        }
        if (response.mode === 'LIVEKIT_PENDING_SETUP') {
          setState('pending');
          return;
        }

        setState('connecting');
        const audioPreset = getAudioCapturePreset(response.musicAudioMode);
        const room = new Room({
          adaptiveStream: true,
          dynacast: true,
          videoCaptureDefaults: {
            resolution: VideoPresets.h360.resolution,
          },
          audioCaptureDefaults: audioPreset,
        });
        activeRoom = room;
        roomRef.current = room;

        const refresh = () => {
          if (!cancelled) syncTiles(room);
        };

        room
          .on(RoomEvent.ParticipantConnected, refresh)
          .on(RoomEvent.ParticipantDisconnected, refresh)
          .on(RoomEvent.TrackSubscribed, (_track: RemoteTrack, _pub: RemoteTrackPublication) => refresh())
          .on(RoomEvent.TrackUnsubscribed, refresh)
          .on(RoomEvent.TrackMuted, refresh)
          .on(RoomEvent.TrackUnmuted, refresh)
          .on(RoomEvent.LocalTrackPublished, refresh)
          .on(RoomEvent.LocalTrackUnpublished, refresh)
          .on(RoomEvent.ActiveSpeakersChanged, refresh)
          .on(RoomEvent.Disconnected, () => {
            if (!cancelled) navigate('/live');
          });

        await room.connect(response.livekitUrl, response.token);

        if (response.role !== 'parent_observer') {
          try {
            await room.localParticipant.setMicrophoneEnabled(true, audioPreset);
            setMicEnabled(true);
          } catch {
            setMicEnabled(false);
          }
          if (response.role === 'teacher') {
            try {
              await room.localParticipant.setCameraEnabled(true);
              setCamEnabled(true);
            } catch {
              setCamEnabled(false);
            }
          }
        } else {
          setMicEnabled(false);
          setCamEnabled(false);
        }

        if (!cancelled) {
          syncTiles(room);
          setState('connected');
        }
      } catch (err) {
        if (!cancelled) {
          setState('error');
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to enter the live classroom.'
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      if (activeRoom) {
        void activeRoom.disconnect();
      }
      roomRef.current = null;
    };
  }, [accessCode, enrollmentId, navigate, programId, requestedRole, syncTiles]);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room || joinInfo?.role === 'parent_observer') return;
    const next = !micEnabled;
    await room.localParticipant.setMicrophoneEnabled(next, getAudioCapturePreset(musicMode));
    setMicEnabled(next);
    syncTiles(room);
  };

  const toggleCam = async () => {
    const room = roomRef.current;
    if (!room || joinInfo?.role === 'parent_observer') return;
    const next = !camEnabled;
    await room.localParticipant.setCameraEnabled(next, { facingMode });
    setCamEnabled(next);
    syncTiles(room);
  };

  const switchCamera = async () => {
    const room = roomRef.current;
    if (!room || !camEnabled) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const localTrack = camPub?.videoTrack as LocalVideoTrack | undefined;
    if (localTrack) {
      await localTrack.restartTrack({ facingMode: nextFacing });
    } else {
      await room.localParticipant.setCameraEnabled(true, { facingMode: nextFacing });
    }
    setFacingMode(nextFacing);
    syncTiles(room);
  };

  const toggleScreenShare = async () => {
    const room = roomRef.current;
    if (!room || joinInfo?.role === 'parent_observer') return;
    const next = !screenSharing;
    try {
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenSharing(next);
      syncTiles(room);
    } catch {
      setScreenSharing(false);
    }
  };

  const toggleAudioOnly = () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !audioOnlyMode;
    setAudioOnlyMode(next);
    room.remoteParticipants.forEach((participant) => {
      participant.videoTrackPublications.forEach((pub) => {
        pub.setSubscribed(!next);
      });
    });
    syncTiles(room);
  };

  const toggleMusicMode = async () => {
    const room = roomRef.current;
    if (!room || joinInfo?.role === 'parent_observer') return;
    const next = !musicMode;
    setMusicMode(next);
    if (micEnabled) {
      await room.localParticipant.setMicrophoneEnabled(false);
      await room.localParticipant.setMicrophoneEnabled(true, getAudioCapturePreset(next));
    }
  };

  const leaveRoom = async () => {
    if (roomRef.current) {
      await roomRef.current.disconnect();
    }
    navigate(requestedRole === 'teacher' ? '/teacher/live-classes' : '/live');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-white">
      <Helmet>
        <title>{joinInfo?.programTitle || 'Live Classroom'} | Soma AI</title>
      </Helmet>

      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-rose-300">
            <Radio className="h-3.5 w-3.5" /> Live
          </span>
          <div>
            <h1 className="text-sm font-black sm:text-base">
              {joinInfo?.programTitle || 'Soma AI Live Classroom'}
            </h1>
            {joinInfo?.teacherName && (
              <p className="text-xs text-slate-400">Host: {joinInfo.teacherName}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {joinInfo?.role === 'parent_observer' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
              <Eye className="h-3.5 w-3.5" /> Parent Observer (Listen-only)
            </span>
          )}
          {musicMode && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/20 px-3 py-1 text-xs font-bold text-fuchsia-300">
              <Music className="h-3.5 w-3.5" /> Studio Music Audio
            </span>
          )}
          {audioOnlyMode && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
              <Wifi className="h-3.5 w-3.5" /> 3G Data Saver
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6">
        {(state === 'loading' || state === 'connecting') && (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-300">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
            <p className="text-sm font-semibold">
              {state === 'loading' ? 'Verifying your paid seat...' : 'Joining low-data live classroom...'}
            </p>
          </div>
        )}

        {state === 'error' && (
          <div className="mx-auto mt-12 max-w-lg rounded-3xl border border-rose-500/30 bg-rose-950/30 p-8 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
            <h2 className="mt-3 text-xl font-black">Could not enter classroom</h2>
            <p className="mt-2 text-sm text-rose-200">{errorMessage}</p>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="mt-6 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-900 hover:bg-slate-200"
            >
              Go Back
            </button>
          </div>
        )}

        {state === 'fallback' && joinInfo?.mode === 'EXTERNAL_FALLBACK' && (
          <div className="mx-auto mt-12 max-w-lg rounded-3xl border border-emerald-500/30 bg-slate-900 p-8 text-center">
            <Video className="mx-auto h-10 w-10 text-emerald-400" />
            <h2 className="mt-3 text-xl font-black">Your Paid Seat Is Verified</h2>
            <p className="mt-2 text-sm text-slate-300">
              This class is hosted on the teacher&apos;s backup live meeting room. Tap below to join now.
            </p>
            <a
              href={joinInfo.externalMeetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400"
            >
              Open Live Meeting Room <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        )}

        {state === 'pending' && joinInfo?.mode === 'LIVEKIT_PENDING_SETUP' && (
          <div className="mx-auto mt-12 max-w-xl rounded-3xl border border-amber-500/30 bg-slate-900 p-8">
            <Server className="h-10 w-10 text-amber-400" />
            <h2 className="mt-3 text-xl font-black">LiveKit Server Setup Pending</h2>
            <p className="mt-2 text-sm text-slate-300">{joinInfo.message}</p>
            <div className="mt-4 rounded-xl bg-slate-950 p-4 font-mono text-xs text-emerald-300">
              npx supabase secrets set LIVEKIT_URL=wss://live.somaai.co.ke LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=...
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Full Contabo VPS Docker Compose files are ready in <code>infra/contabo-livekit/</code>.
              Teachers can also paste a Google Meet or Zoom backup link inside Teacher Live Studio immediately.
            </p>
            <button
              type="button"
              onClick={() => navigate(requestedRole === 'teacher' ? '/teacher/live-classes' : '/live')}
              className="mt-6 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-900"
            >
              Return
            </button>
          </div>
        )}

        {state === 'connected' && (
          <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tiles.map((tile) => (
              <MediaTile key={tile.identity} tile={tile} />
            ))}
          </div>
        )}
      </main>

      {state === 'connected' && (
        <footer className="sticky bottom-0 flex flex-wrap items-center justify-center gap-2 border-t border-slate-800 bg-slate-950/95 px-4 py-3 backdrop-blur sm:gap-3">
          {joinInfo?.role !== 'parent_observer' && (
            <>
              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  micEnabled ? 'bg-slate-800 text-white hover:bg-slate-700' : 'bg-rose-600 text-white'
                }`}
              >
                {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                {micEnabled ? 'Mute' : 'Unmute'}
              </button>

              <button
                type="button"
                onClick={() => void toggleCam()}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  camEnabled ? 'bg-slate-800 text-white hover:bg-slate-700' : 'bg-rose-600 text-white'
                }`}
              >
                {camEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                {camEnabled ? 'Stop Cam' : 'Start Cam'}
              </button>

              {camEnabled && (
                <button
                  type="button"
                  onClick={() => void switchCamera()}
                  title="Switch front/back camera for Art or Piano hands view"
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <RefreshCw className="h-4 w-4" /> Flip Cam
                </button>
              )}

              <button
                type="button"
                onClick={() => void toggleScreenShare()}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                  screenSharing ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-white hover:bg-slate-700'
                }`}
              >
                <MonitorUp className="h-4 w-4" /> Share
              </button>

              <button
                type="button"
                onClick={() => void toggleMusicMode()}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                  musicMode ? 'bg-fuchsia-600 text-white' : 'bg-slate-800 text-white hover:bg-slate-700'
                }`}
              >
                <Music className="h-4 w-4" /> Music Audio
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleAudioOnly}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
              audioOnlyMode ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            <Wifi className="h-4 w-4" /> {audioOnlyMode ? '3G Saver ON' : '3G Saver'}
          </button>

          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-black text-white hover:bg-rose-500"
          >
            <PhoneOff className="h-4 w-4" /> Leave
          </button>
        </footer>
      )}
    </div>
  );
};

export default LiveClassroomRoomPage;
