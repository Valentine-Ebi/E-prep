import test from 'node:test';
import assert from 'node:assert/strict';
import { canPracticeExam, validPastSelection } from '../server/quiz/access.mjs';
import { POST as pastQuestions } from '../api/quiz/past.mjs';
import { cleanQuizCatalog } from '../server/quiz/catalog.mjs';

test('catalog drops blank exams and malformed rows without changing valid exam names', () => {
  assert.deepEqual(cleanQuizCatalog([
    { examType: 'JAMB', subject: 'Mathematics', years: [2024, 2023] },
    { examType: '  ', subject: 'Mathematics', years: [2024] },
    { examType: ' Junior WAEC ', subject: ' Basic Science ', years: [2, 1] },
    { examType: 'NECO', subject: '', years: [2024] },
    { examType: 'WAEC', subject: 'English', years: [] },
    { examType: 'NECO', subject: 'Biology', years: ['2024'] },
  ]), [
    { examType: 'JAMB', subject: 'Mathematics', years: [2024, 2023] },
    { examType: 'Junior WAEC', subject: 'Basic Science', years: [2, 1] },
    { examType: 'WAEC', subject: 'English', years: [] },
    { examType: 'NECO', subject: 'Biology', years: [2024] },
  ]);
  assert.throws(() => cleanQuizCatalog({}), /catalog is invalid/);
});

test('trial can practise any exam; paid access is limited to purchased exams', () => {
  const selected = validPastSelection({ examType: '  Junior WAEC ', subject: ' Basic Science ', year: 2 }, 2026);
  assert.equal(selected.examType, 'junior waec');
  assert.equal(selected.subject, 'basic science');
  assert.equal(selected.upstreamExamType, 'Junior WAEC');
  assert.equal(canPracticeExam({ paidActive: false, trialActive: true }, 'jamb'), true);
  assert.equal(canPracticeExam({ paidActive: false, trialActive: true }, 'waec'), true);
  assert.equal(canPracticeExam({ paidActive: false, trialActive: false }, 'jamb'), false);
  assert.equal(canPracticeExam({ paidActive: true, trialActive: true, activeExams: { jamb: '2027-01-01' } }, 'jamb'), true);
  assert.equal(canPracticeExam({ paidActive: true, trialActive: true, activeExams: { jamb: '2027-01-01' } }, 'waec'), false);
});

test('past question endpoint rejects unauthenticated requests', async () => {
  const response = await pastQuestions(new Request('https://app.iwanpass.com/api/quiz/past', {
    method: 'POST', body: JSON.stringify({ examType: 'WAEC', subject: 'Mathematics', year: 2024 }),
  }));
  assert.equal(response.status, 401);
});
