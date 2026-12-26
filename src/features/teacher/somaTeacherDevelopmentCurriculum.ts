// Original professional-learning material. These exercises are not official KICD
// curriculum outcomes, mandated teaching approaches, examinations, or TSC CPD credit.
export interface DevelopmentQuestion {
  prompt: string;
  options: readonly [string, string, string];
  correct: 0 | 1 | 2;
  explanation: string;
}

export interface DevelopmentModule {
  id: string;
  title: string;
  minutes: number;
  objective: string;
  lesson: { title: string; text: string }[];
  practice: string;
  baseline: DevelopmentQuestion;
  followUp: DevelopmentQuestion;
  checks: readonly [DevelopmentQuestion, DevelopmentQuestion];
}

export const DEVELOPMENT_MODULES: readonly DevelopmentModule[] = [
  {
    id: 'orientation',
    title: 'Grade 10 orientation and source confidence',
    minutes: 6,
    objective: 'Find the right curriculum design, identify your school teaching context and recognise when a source needs verification.',
    lesson: [
      { title: 'Start with your teaching context', text: 'Confirm the pathway, subject and timetable assigned by your school. The Grade 10 catalogue is a discovery tool, not a school placement decision. Check the actual subject offering and current guidance with your department.' },
      { title: 'Verify the original design', text: 'Open the official catalogue, then check the grade, subject, edition and relevant original pages. A file title or a third-party summary alone is not sufficient. Record the document and page reference; pause if the grade is wrong or the source is inaccessible.' },
      { title: 'Separate source facts from suggestions', text: 'Keep a reviewed curriculum reference distinct from your own planning notes and AI suggestions. A reviewed mapping is not evidence of institutional endorsement. Use the curriculum review queue to raise discrepancies.' },
    ],
    practice: 'Choose a subject in the readiness workspace. Find its official design, record the edition and a relevant page reference if accessible, and identify one question to verify with your department. Do not copy the design into an unauthorised service.',
    baseline: { prompt: 'The catalogue link for your Grade 10 subject opens a Grade 11 document. What do you do first?', options: ['Use it because the subject title matches.', 'Flag the mismatch and seek the correct authorised Grade 10 design.', 'Ask AI to invent the missing Grade 10 outcomes.'], correct: 1, explanation: 'The grade and edition must be checked before planning from a source.' },
    followUp: { prompt: 'Two documents have the same subject title but different editions. Which is the sound next step?', options: ['Choose the one with the clearest layout.', 'Combine both without checking.', 'Confirm the applicable edition with the official source and school guidance.'], correct: 2, explanation: 'The applicable edition matters; record and verify it.' },
    checks: [
      { prompt: 'Before planning from a design, which details should you record?', options: ['Grade, subject, edition and relevant source page.', 'Only the subject title.', 'A screenshot of a summary from social media.'], correct: 0, explanation: 'A grade, subject, edition and page reference provide traceability.' },
      { prompt: 'Your school does not offer a subject listed in the catalogue. What should you do?', options: ['Assume every school must offer it.', 'Confirm the actual subject offering and your assignment with your school.', 'Remove it from the national catalogue yourself.'], correct: 1, explanation: 'The catalogue is not evidence of an individual school offering.' },
    ],
  },
  {
    id: 'outcomes',
    title: 'From learning outcomes to a lesson sequence',
    minutes: 8,
    objective: 'Translate a verified outcome into a practical learning sequence without introducing unverified curriculum requirements.',
    lesson: [
      { title: 'Read for observable learning', text: 'After checking the original outcome, identify what learners should be able to demonstrate. Distinguish the topic, the intended learner action and the evidence you will look for. A topic heading alone does not tell you what to assess.' },
      { title: 'Plan backwards', text: 'Start with the demonstration of learning, then choose an activity that prepares learners for it. Identify prior knowledge and the resources needed. Break a complex activity into manageable steps and allow time for feedback.' },
      { title: 'Use a flexible plan', text: 'A lesson may begin with a question, then guided practice, independent application and reflection. This is one possible teaching structure, not a mandated Grade 10 lesson format. Adapt to the verified design, timetable and learners.' },
    ],
    practice: 'Using an outcome you have personally verified, write a short plan: intended learner action, two learning experiences, evidence of understanding and a follow-up action. Check the plan against the original source.',
    baseline: { prompt: 'You have confirmed an outcome involving a learner demonstration. What is the best starting point for planning?', options: ['Select a textbook chapter and ignore the outcome.', 'Assign a fixed number of lessons without checking.', 'Describe the evidence that would show the learner achieved the outcome.'], correct: 2, explanation: 'Plan backwards from the intended demonstration of learning.' },
    followUp: { prompt: 'The draft lesson is interesting but does not help learners demonstrate the verified outcome. What should you do?', options: ['Revise the activity and the evidence so they support the outcome.', 'Keep it because the slides look good.', 'Change the official outcome to fit the activity.'], correct: 0, explanation: 'Teaching activity and evidence should support the verified outcome.' },
    checks: [
      { prompt: 'Which is a stronger planning note?', options: ['Cover the topic today.', 'Learners demonstrate the verified skill and explain their approach; observe evidence and respond.', 'Finish every page, regardless of understanding.'], correct: 1, explanation: 'An observable learner action and evidence guide lesson preparation.' },
      { prompt: 'How should you treat a suggested lesson structure?', options: ['As an official requirement for all subjects.', 'As a replacement for the verified design.', 'As an adaptable teaching approach, subject to the design and context.'], correct: 2, explanation: 'Teaching approaches should be adaptable and not falsely presented as curriculum rules.' },
    ],
  },
  {
    id: 'active',
    title: 'Practical and active learning experiences',
    minutes: 7,
    objective: 'Design purposeful, low-resource activities that give learners opportunities to think, practise and explain.',
    lesson: [
      { title: 'Make the learner action visible', text: 'Give a clear task, a manageable goal and a way for learners to show their thinking. Short demonstrations, paired explanations, structured discussions and simple investigations can support active learning when appropriate.' },
      { title: 'Prepare for resource constraints', text: 'List essential materials and identify safe alternatives. Consider shared stations, rotating roles, sketches, locally available safe materials and teacher-led demonstrations. Do not improvise hazardous experiments or equipment; follow school safety guidance.' },
      { title: 'Check participation', text: 'In group tasks, assign meaningful roles and rotate them. Ask each learner to explain a choice or submit a short individual reflection so that group work does not hide individual difficulties.' },
    ],
    practice: 'Redesign one existing activity for a large class with limited materials. Choose group roles, a safe alternative resource, an individual evidence check and a time-saving routine.',
    baseline: { prompt: 'A practical activity requires more equipment than the school has. What is the best first response?', options: ['Find a safe alternative or use well-managed rotations while preserving the learning goal.', 'Cancel all practical learning.', 'Use an unsafe improvised substitute.'], correct: 0, explanation: 'Safe adaptations can preserve a learning goal despite limited equipment.' },
    followUp: { prompt: 'One learner does all the group work while others watch. What should you change?', options: ['Give everyone the same feedback without observing.', 'Give each participant a role and ask for individual evidence of understanding.', 'End all collaborative work permanently.'], correct: 1, explanation: 'Meaningful roles and individual evidence improve participation.' },
    checks: [
      { prompt: 'Which activity design best supports active learning?', options: ['Learners passively copy a solution.', 'A random activity unrelated to the goal.', 'A focused task in which learners explain decisions and the teacher observes learning.'], correct: 2, explanation: 'Active learning should be purposeful and observable.' },
      { prompt: 'When a proposed practical alternative is unsafe, what is appropriate?', options: ['Choose a safe alternative or seek guidance before proceeding.', 'Proceed if fewer learners participate.', 'Ask learners to improvise without supervision.'], correct: 0, explanation: 'Safety takes priority over completing an activity.' },
    ],
  },
  {
    id: 'inclusion',
    title: 'Inclusive teaching and differentiation',
    minutes: 7,
    objective: 'Adapt participation, presentation and support while keeping the intended learning goal clear.',
    lesson: [
      { title: 'Anticipate barriers', text: 'Consider language, prior knowledge, accessibility of instructions, resources and time. Offer multiple ways to engage with a task where appropriate. Do not make assumptions about an individual learner based on a label.' },
      { title: 'Scaffold without lowering expectations', text: 'Use worked examples, chunked steps, visuals, clear vocabulary, peer support and gradually reduced prompts. Adapt the process or format when appropriate while checking that the intended learning goal remains the same.' },
      { title: 'Reflect and adjust', text: 'Look for who is participating, who needs further support and which barriers remain. Follow the school process for accommodations, and discuss unresolved barriers with the relevant support staff. Do not disclose identifiable learner information in AI tools.' },
    ],
    practice: 'Choose one task and write two ways to make its instructions or resources more accessible, plus a way to check whether every learner can participate. Keep any learner-specific details private.',
    baseline: { prompt: 'Some learners cannot access a written task as presented. What should you first consider?', options: ['Exclude them from the task.', 'Adapt the presentation or support while preserving the learning goal.', 'Assume they cannot learn the concept.'], correct: 1, explanation: 'Adapt access and support without making assumptions about ability.' },
    followUp: { prompt: 'A learner performs better with step-by-step prompts. How can you support independence?', options: ['Keep every prompt forever.', 'Remove all support immediately.', 'Gradually reduce prompts as evidence of understanding grows.'], correct: 2, explanation: 'Scaffolding supports gradual independent performance.' },
    checks: [
      { prompt: 'Which change is an example of better access?', options: ['Offer clear visual and verbal instructions where appropriate.', 'Assign no learning goal to struggling learners.', 'Publish personal details to get AI advice.'], correct: 0, explanation: 'Accessible presentation can support the same learning goal.' },
      { prompt: 'What should you do about unresolved accommodation needs?', options: ['Invent a diagnosis.', 'Follow the school support process and seek appropriate guidance.', 'Share learner records with an unapproved service.'], correct: 1, explanation: 'Use appropriate school support processes and protect confidentiality.' },
    ],
  },
  {
    id: 'assessment',
    title: 'Formative evidence and constructive feedback',
    minutes: 8,
    objective: 'Identify practical evidence of understanding and use it to guide feedback and next teaching steps.',
    lesson: [
      { title: 'Look for relevant evidence', text: 'Choose a short demonstration, explanation, observation, product or reflection that relates to the verified learning outcome. Make the success indicators clear in language the learners understand.' },
      { title: 'Provide actionable feedback', text: 'Name what the learner has demonstrated, identify a specific next step and provide time to act on the feedback. A score without guidance may not tell the learner how to improve.' },
      { title: 'Use evidence to plan the next lesson', text: 'Review common misunderstandings and decide whether to reteach, give guided practice or extend the task. Check official assessment directions and school requirements separately; this module is about formative teaching practice, not official grading rules.' },
    ],
    practice: 'Design a brief check for a verified outcome. Write what evidence you would observe, two possible feedback statements and how you would adapt the next lesson if learners struggle.',
    baseline: { prompt: 'A short class check reveals that many learners misunderstand the same idea. What is the most useful response?', options: ['Record the marks and move on.', 'Give everyone a lower grade without feedback.', 'Adjust the next learning experience and give targeted feedback.'], correct: 2, explanation: 'Formative evidence informs the next teaching action.' },
    followUp: { prompt: 'Which feedback is most useful for improvement?', options: ['Identify what was demonstrated and give a specific next action.', 'Only say well done or wrong.', 'Compare the learner publicly with classmates.'], correct: 0, explanation: 'Specific, constructive feedback offers a pathway to improvement.' },
    checks: [
      { prompt: 'Which assessment evidence should you prioritise?', options: ['A task that is easiest to mark even if unrelated.', 'Evidence directly related to the verified outcome.', 'Only how quietly learners worked.'], correct: 1, explanation: 'Evidence should relate to the intended outcome.' },
      { prompt: 'How should you handle an unverified official grading rule?', options: ['Invent an official rule from general pedagogy.', 'Apply any online rubric as official.', 'Check the applicable authorised guidance before using it.'], correct: 2, explanation: 'General teaching advice cannot substitute for official assessment requirements.' },
    ],
  },
  {
    id: 'responsible-ai',
    title: 'Responsible AI and peer-supported implementation',
    minutes: 6,
    objective: 'Use AI for preparation responsibly, recognise limitations and raise curriculum implementation challenges through appropriate channels.',
    lesson: [
      { title: 'Use the right assistance mode', text: 'General teaching practice offers suggestions but does not establish official Grade 10 requirements. Verified curriculum guidance is available only when an authorised source and independently reviewed outcome are available for the pilot.' },
      { title: 'Keep the teacher in control', text: 'Check AI suggestions against the original design, adapt them for your classroom and review any generated material before use. Do not enter identifiable learner details or restricted documents. Never treat an AI response as KICD approval.' },
      { title: 'Build a feedback routine', text: 'Discuss unresolved curriculum questions with a department or trainer. Record recurring challenge categories without names or learner records. A shared pilot summary can help identify areas needing support without claiming to measure national implementation.' },
    ],
    practice: 'Open the Soma Teacher AI assistant in general practice mode and ask for a low-resource teaching approach without identifying any learner. Compare its suggestion with your verified plan, modify it and identify one question for your department.',
    baseline: { prompt: 'An AI answer states that a particular strand is compulsory, but gives no verified source. What should you do?', options: ['Treat it as an unverified suggestion and check the original authorised design.', 'Publish it to learners immediately.', 'Assume the assistant has official authority.'], correct: 0, explanation: 'Unverified AI claims are not curriculum evidence.' },
    followUp: { prompt: 'What information is appropriate in a shared pilot feedback report?', options: ['Names and private learner records.', 'Fixed challenge categories and de-identified progress indicators, shared voluntarily.', 'A copy of a restricted curriculum document.'], correct: 1, explanation: 'Minimise data and avoid learner-identifiable or restricted material.' },
    checks: [
      { prompt: 'When should you use verified curriculum guidance?', options: ['Whenever the AI sounds confident.', 'Whenever someone uploads an unauthorised document.', 'When the relevant authorised source and reviewed outcome have been confirmed.'], correct: 2, explanation: 'Grounded guidance depends on an appropriate, reviewed source.' },
      { prompt: 'What is the role of a teacher after receiving an AI teaching suggestion?', options: ['Review, verify, adapt and decide whether it is appropriate.', 'Use the first answer as mandatory guidance.', 'Treat every suggestion as an official assessment.'], correct: 0, explanation: 'The teacher remains responsible for classroom decisions.' },
    ],
  },
];

export const CHALLENGE_CATEGORIES = [
  { id: 'source-access', label: 'Access to the correct curriculum design' },
  { id: 'outcome-interpretation', label: 'Interpreting learning outcomes' },
  { id: 'planning-time', label: 'Time for lesson and scheme preparation' },
  { id: 'resources', label: 'Practical materials and equipment' },
  { id: 'inclusion', label: 'Inclusion and differentiated instruction' },
  { id: 'assessment', label: 'Formative evidence and assessment guidance' },
  { id: 'training-support', label: 'Training and departmental support' },
  { id: 'digital-access', label: 'Digital access and confidence' },
] as const;
