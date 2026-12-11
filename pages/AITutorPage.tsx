import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { generateTutorResponse, type TutorTurn } from '@/services/geminiService';
import { authApi } from '@/services/authApi';

type TutorMessage = TutorTurn & {
  id: string;
  pending?: boolean;
};

const suggestions = [
  'Explain quadratic equations simply',
  'How do I balance chemical equations?',
  'Give me a JAMB-style question on motion',
  'Help me remember the parts of a cell',
];

const AITutorPage = () => {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [access, setAccess] = useState<'loading' | 'paid' | 'unpaid' | 'error'>('loading');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    authApi<{ membership: { paidActive: boolean } }>('/api/quiz/access')
      .then(result => { if (active) setAccess(result.membership.paidActive ? 'paid' : 'unpaid'); })
      .catch(() => { if (active) setAccess('error'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isSending]);

  const sendMessage = async (value: string) => {
    const content = value.trim();
    if (!content || isSending || access !== 'paid') return;

    const userMessage: TutorMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content,
    };
    const pendingMessage: TutorMessage = {
      id: `tutor-${Date.now()}`,
      role: 'assistant',
      content: '',
      pending: true,
    };
    const conversation = [...messages, userMessage];
    setMessages([...conversation, pendingMessage]);
    setInput('');
    setIsSending(true);

    try {
      const response = await generateTutorResponse(conversation.map(({ role, content: turnContent }) => ({
        role,
        content: turnContent,
      })));
      setMessages(current => current.map(message => message.id === pendingMessage.id
        ? { ...message, content: response, pending: false }
        : message));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The tutor could not respond just now. Please try again.';
      setMessages(current => current.map(item => item.id === pendingMessage.id
        ? { ...item, content: message, pending: false }
        : item));
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  const startNewChat = () => {
    if (!isSending) setMessages([]);
  };

  if (access !== 'paid') {
    return <main className="ui-page study-main min-h-screen px-4 py-10 sm:px-7">
      <section className="ui-panel mx-auto max-w-[720px] p-6 sm:p-8">
        <h1 className="text-[30px] font-semibold text-[#172947]">AI tutor</h1>
        <p className="mt-3 text-[16px] text-[#60718B]" role="status">
          {access === 'loading' ? 'Checking your exam plan…' : access === 'error'
            ? 'Could not check your exam plan. Please refresh and try again.'
            : 'The AI tutor is available with an active paid exam plan. Your trial includes past questions.'}
        </p>
        {access === 'unpaid' && <a href="/subscription" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#2E69BF] px-5 text-white">View exam plans</a>}
      </section>
    </main>;
  }

  return (
    <div className="ui-page">
      <main className="study-main ai-tutor-main min-h-screen">
        <div className="ai-tutor-layout">
          <header className="ai-tutor-heading">
            <div>
              <h1>AI tutor</h1>
            </div>
            <button
              type="button"
              onClick={startNewChat}
              disabled={!messages.length || isSending}
              className="ai-tutor-new-chat"
            >
              <RestartAltRoundedIcon sx={{ fontSize: 18 }} /> New chat
            </button>
          </header>

          <section aria-label="AI tutor conversation" className="ai-tutor-shell">
            <div className={`ai-tutor-messages${messages.length ? ' has-conversation' : ''}`} aria-live="polite">
              {!messages.length ? (
                <div className="ai-tutor-empty">
                  <div className="ai-tutor-empty-copy">
                    <h3>What are you working on?</h3>
                    <p>Ask for an explanation, a worked example, or a practice question for your next exam.</p>
                    <h4>Try a prompt</h4>
                    <div className="ai-tutor-suggestions">
                    {suggestions.map(prompt => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="ai-tutor-suggestion"
                      >
                        {prompt}
                      </button>
                    ))}
                    </div>
                  </div>
                  <figure className="ai-tutor-art">
                    {/* Source: SketchValley AI Learning & Education Robot with Teacher (https://sketchvalley.com/illustration/ai-learning-education-robot-with-teacher/); commercial use allowed, no attribution required. */}
                    <img src="/ai-learning-robot-teacher.webp" width={900} height={640} alt="A teacher with a book and pencil beside a friendly AI learning assistant" />
                  </figure>
                </div>
              ) : (
                <div className="ai-tutor-transcript">
                  {messages.map(message => (
                    <div key={message.id} className={`ai-tutor-message-row ${message.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                      <div className={`ai-tutor-message ${message.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                        <p className="ai-tutor-message-label">
                          {message.role === 'user' ? 'You' : 'iWanPass tutor'}
                        </p>
                        {message.pending ? (
                          <p className="ai-tutor-message-content is-pending">Thinking through this…</p>
                        ) : (
                          <p className="ai-tutor-message-content">{message.content}</p>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="ai-tutor-composer">
              <div className="ai-tutor-composer-field">
                <label className="sr-only" htmlFor="tutor-message">Your question</label>
                <textarea
                  id="tutor-message"
                  rows={2}
                  value={input}
                  onChange={event => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask your tutor a question…"
                  className="ai-tutor-input"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isSending}
                  aria-label="Send question"
                  className="ai-tutor-send"
                >
                  <SendRoundedIcon sx={{ fontSize: 19 }} />
                </button>
              </div>
              <p className="ai-tutor-composer-hint">Press Enter to send · Shift + Enter for a new line</p>
            </form>
          </section>
          <p className="ai-tutor-footnote">Use the tutor to support your study; check important facts against your course materials.</p>
        </div>
      </main>
    </div>
  );
};

export default AITutorPage;
