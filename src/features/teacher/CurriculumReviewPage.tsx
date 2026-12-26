import { CurriculumReviewQueue } from '../../components/CurriculumReviewQueue';
import { Grade10CurriculumStagingPanel } from '../../components/Grade10CurriculumStagingPanel';

export default function CurriculumReviewPage() {
  return <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
    <div>
      <h1 className="mb-3 text-2xl font-bold">Curriculum review</h1>
      <p className="text-slate-600">Review the mappings assigned to your account against the original KICD document. Sign in with the account your administrator assigned.</p>
    </div>
    <CurriculumReviewQueue />
    <Grade10CurriculumStagingPanel mode="teacher" />
  </main>;
}
