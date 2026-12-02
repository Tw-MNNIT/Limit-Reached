
import { useState, useEffect, useRef } from "react";
import MarkdownMessage from "../components/MarkdownMessage";
import "./Chat.css";
import {
  Send,
  Plus,
  MessageCircle,
  Sparkles,
  PanelLeft,
  Check,
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
} from "lucide-react";

import api from "../services/api";
import { useVoiceInput } from "../hooks/useVoiceInput";

import {
  speakText,
  stopSpeaking,
  getSpeechLanguage,
  subscribeToSpeechState,
} from "../services/voiceService";

const defaultAssistantPreferences = {
  voiceResponses: true,
  speechRate: 1,
  language: "English",
};

export default function Chat() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [assistantPreferences, setAssistantPreferences] =
    useState(defaultAssistantPreferences);

  const textareaRef = useRef(null);
  const messagesEndRef = useRef(null);

  // Voice input
  const {
    isListening,
    error: voiceError,
    startListening,
    stopListening,
  } = useVoiceInput(
    (transcript) => {
      setMessage((previous) =>
        previous ? `${previous} ${transcript}` : transcript
      );

      textareaRef.current?.focus();
    },
    "hi-IN"
  );

  // Load conversations and saved assistant preferences
  useEffect(() => {
    loadConversations();
    loadAssistantPreferences();

    return () => {
      stopSpeaking();
    };
  }, []);

  // Load saved voice preferences
  async function loadAssistantPreferences() {
    try {
      const response = await api.get("/settings");

      const savedPreferences =
        response.data.settings?.assistantPreferences;

      if (savedPreferences) {
        setAssistantPreferences({
          ...defaultAssistantPreferences,
          ...savedPreferences,
        });
      }
    } catch (error) {
      console.error(
        "Unable to load assistant preferences:",
        error
      );
    }
  }

  // Stop speech if voice responses are disabled
  useEffect(() => {
    if (!assistantPreferences.voiceResponses) {
      stopSpeaking();
    }
  }, [assistantPreferences.voiceResponses]);

  // Track actual browser speech activity
  useEffect(() => {
    const unsubscribe = subscribeToSpeechState(
      (speaking) => {
        setIsSpeaking(speaking);
      }
    );

    return unsubscribe;
  }, []);

  // Automatically resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";

    const maxHeight = 220;

    const nextHeight = Math.min(
      textarea.scrollHeight,
      maxHeight
    );

    textarea.style.height = `${nextHeight}px`;

    textarea.style.overflowY =
      textarea.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [message]);

  // Scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, loading]);

  async function loadConversations() {
    try {
      const response = await api.get("/conversations");

      setConversations(response.data.conversations || []);
    } catch (error) {
      console.error(
        "Unable to load conversations:",
        error
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  // Speak using the saved preferences
  function speakResponse(text) {
    if (!assistantPreferences.voiceResponses || !text) {
      return;
    }

    const language = getSpeechLanguage(
      text,
      assistantPreferences.language
    );

    speakText(
      text,
      language,
      assistantPreferences.speechRate
    );
  }

  // Send typed or voice-transcribed message
  async function sendMessage(e) {
    e.preventDefault();

    const text = message.trim();

    if (!text || loading) return;

    if (isListening) {
      stopListening();
    }

    stopSpeaking();

    setMessages((prev) => [
      ...prev,
      {
        text,
        sender: "You",
      },
    ]);

    setMessage("");
    setLoading(true);

    try {
      const response = await api.post("/ai/chat", {
        message: text,
        conversationId,
      });

      setConversationId(response.data.conversationId);

      const reply = response.data.reply;

      setMessages((prev) => [
        ...prev,
        {
          text: reply,
          sender: "JOI",
          pendingActions: response.data.pendingActions || [],
        },
      ]);

      // Automatically speak JOI's reply when enabled
      speakResponse(reply);

      await loadConversations();
    } catch (error) {
      const errorData = error.response?.data;

      if (errorData?.conversationId) {
        setConversationId(errorData.conversationId);
        await loadConversations();
      }

      let errorMessage =
        errorData?.message ||
        "Unable to connect to JOI. Please try again.";

      // Handle Groq / AI service daily usage limit
      if (
        errorData?.code === "AI_RATE_LIMIT" ||
        error.response?.status === 429
      ) {
        const retryAfter = errorData?.retryAfterSeconds;

        if (
          typeof retryAfter === "number" &&
          retryAfter > 0
        ) {
          const minutes = Math.floor(retryAfter / 60);
          const seconds = retryAfter % 60;

          const waitTime =
            minutes > 0
              ? `${minutes} minute(s) ${seconds} second(s)`
              : `${seconds} second(s)`;

          errorMessage =
            `JOI has temporarily reached its AI usage limit. ` +
            `Please try again in approximately ${waitTime}. ` +
            `Your message is still visible in this chat.`;
        } else {
          errorMessage =
            "JOI has temporarily reached its AI usage limit. " +
            "Please try again after a little while. " +
            "Your message is still visible in this chat.";
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          text: errorMessage,
          sender: "JOI",
          isError: true,
        },
      ]);

      console.error("JOI chat request failed:", error);
    } finally {
      setLoading(false);
      textareaRef.current?.focus();
    }
  }

  // Confirm or reject JOI's proposed actions
  async function handleToolAction(
    action,
    decision,
    messageIndex
  ) {
    const actionId = action.id || action._id;

    if (!actionId || actionLoadingId) return;

    setActionLoadingId(actionId);

    try {
      const endpoint =
        decision === "confirm"
          ? `/tools/${actionId}/confirm`
          : `/tools/${actionId}/reject`;

      const response = await api.post(endpoint);

      setMessages((prev) =>
        prev.map((msg, index) => {
          if (index !== messageIndex) return msg;

          return {
            ...msg,
            pendingActions: (msg.pendingActions || []).map(
              (item) => {
                const itemId = item.id || item._id;

                if (itemId !== actionId) return item;

                return {
                  ...item,
                  status:
                    decision === "confirm"
                      ? "confirmed"
                      : "rejected",
                  feedback: response.data.message,
                };
              }
            ),
          };
        })
      );
    } catch (error) {
      const errorMessage =
        error.response?.data?.message ||
        "Unable to process this action. Please try again.";

      setMessages((prev) =>
        prev.map((msg, index) => {
          if (index !== messageIndex) return msg;

          return {
            ...msg,
            pendingActions: (msg.pendingActions || []).map(
              (item) => {
                const itemId = item.id || item._id;

                if (itemId !== actionId) return item;

                return {
                  ...item,
                  feedback: errorMessage,
                };
              }
            ),
          };
        })
      );
    } finally {
      setActionLoadingId(null);
    }
  }

  // Open an existing conversation
  async function openConversation(id) {
    if (
      loading ||
      actionLoadingId ||
      id === conversationId
    ) {
      return;
    }

    stopSpeaking();
    stopListening();

    try {
      const response = await api.get(
        `/conversations/${id}`
      );

      const conversation = response.data.conversation;

      setConversationId(conversation._id);

      setMessages(
        conversation.messages.map((msg) => ({
          text: msg.content,
          sender: msg.role === "user" ? "You" : "JOI",
        }))
      );
    } catch (error) {
      console.error(
        "Unable to open conversation:",
        error
      );

      alert(
        error.response?.data?.message ||
          "Unable to open this conversation."
      );
    }
  }

  // Start a new chat
  function newChat() {
    if (loading || actionLoadingId) return;

    stopSpeaking();
    stopListening();

    setConversationId(null);
    setMessages([]);
    setMessage("");

    textareaRef.current?.focus();
  }

  function handleComposerKeyDown(e) {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing
    ) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  // Toggle voice input
  function handleVoiceToggle() {
    if (isListening) {
      stopListening();
    } else {
      stopSpeaking();
      startListening();
    }
  }

  // Manually speak a JOI response
  function handleSpeak(text) {
    speakResponse(text);
  }

  // Determine current avatar state
  const avatarState = isListening
    ? "listening"
    : loading
      ? "thinking"
      : isSpeaking
        ? "speaking"
        : "idle";

  function renderMessageContent(msg) {
    if (msg.sender === "You") {
      return (
        <div className="user-message-text">
          {msg.text}
        </div>
      );
    }

    if (msg.isError) {
      return (
        <div className="assistant-error-text">
          {msg.text}
        </div>
      );
    }

    return <MarkdownMessage content={msg.text} />;
  }

  // Render pending tool actions
  function renderPendingActions(msg, messageIndex) {
    if (!msg.pendingActions?.length) return null;

    return (
      <div className="joi-pending-actions">
        {msg.pendingActions.map((action, actionIndex) => {
          const actionId = action.id || action._id;

          const isBusy = actionLoadingId === actionId;

          const isHandled =
            action.status === "confirmed" ||
            action.status === "rejected";

          return (
            <div
              className="joi-action-card"
              key={actionId || actionIndex}
            >
              <div className="joi-action-description">
                <strong>Confirmation required</strong>

                <p>
                  {action.message ||
                    "JOI wants to perform an action."}
                </p>
              </div>

              {!isHandled ? (
                <div className="joi-action-buttons">
                  <button
                    type="button"
                    className="joi-action-confirm"
                    onClick={() =>
                      handleToolAction(
                        action,
                        "confirm",
                        messageIndex
                      )
                    }
                    disabled={Boolean(actionLoadingId)}
                  >
                    <Check size={15} />

                    {isBusy ? "Processing..." : "Confirm"}
                  </button>

                  <button
                    type="button"
                    className="joi-action-reject"
                    onClick={() =>
                      handleToolAction(
                        action,
                        "reject",
                        messageIndex
                      )
                    }
                    disabled={Boolean(actionLoadingId)}
                  >
                    <X size={15} />
                    Reject
                  </button>
                </div>
              ) : (
                <p className="joi-action-feedback">
                  {action.feedback ||
                    (action.status === "confirmed"
                      ? "Action confirmed."
                      : "Action rejected.")}
                </p>
              )}

              {!isHandled && action.feedback && (
                <p className="joi-action-error">
                  {action.feedback}
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="chat-workspace">
      {historyOpen && (
        <aside className="sidebar chat-history-sidebar">
          <div className="chat-history-top">
            <p className="history-title">YOUR CHATS</p>

            <button
              className="history-collapse"
              type="button"
              onClick={() => setHistoryOpen(false)}
              aria-label="Hide chat history"
              title="Hide chat history"
            >
              <PanelLeft size={17} />
            </button>
          </div>

          <button
            className="new-chat-button"
            type="button"
            onClick={newChat}
            disabled={loading || Boolean(actionLoadingId)}
          >
            <Plus size={18} />
            <span>New Chat</span>
          </button>

          <div className="history-list">
            {historyLoading ? (
              <p className="history-empty">
                Loading chats...
              </p>
            ) : conversations.length === 0 ? (
              <p className="history-empty">
                Your conversations will appear here.
              </p>
            ) : (
              conversations.map((chat) => (
                <button
                  className={`history-item ${
                    conversationId === chat._id ? "active" : ""
                  }`}
                  key={chat._id}
                  type="button"
                  onClick={() => openConversation(chat._id)}
                  disabled={loading || Boolean(actionLoadingId)}
                  title={chat.title || "New Chat"}
                >
                  <MessageCircle size={16} />

                  <span>{chat.title || "New Chat"}</span>
                </button>
              ))
            )}
          </div>
        </aside>
      )}

      <main className="chat-main">
        <header className="chat-topbar">
          <div className="chat-topbar-title">
            {!historyOpen && (
              <button
                className="history-collapse"
                type="button"
                onClick={() => setHistoryOpen(true)}
                aria-label="Show chat history"
                title="Show chat history"
              >
                <PanelLeft size={18} />
              </button>
            )}

            {/* Animated JOI Avatar */}
            <div
              className={`chat-topbar-avatar joi-avatar joi-avatar-${avatarState}`}
              role="img"
              aria-label={`JOI is ${avatarState}`}
            >
              <div className="joi-avatar-orbit joi-avatar-orbit-one" />
              <div className="joi-avatar-orbit joi-avatar-orbit-two" />

              <div className="joi-avatar-core">
                <Sparkles size={19} />
              </div>

              <div className="joi-avatar-wave">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>

            <div>
              <span className="chat-assistant-name">
                JOI Assistant
              </span>

              <span className="chat-assistant-status">
                <span className="online-dot" />

                {isListening
                  ? "Listening..."
                  : loading
                    ? "Thinking..."
                    : isSpeaking
                      ? "Speaking..."
                      : "Ready to help"}
              </span>
            </div>
          </div>
        </header>

        <section className="messages" aria-live="polite">
          <div className="chat-conversation">
            {messages.length === 0 ? (
              <div className="welcome">
                <div className="welcome-icon">
                  <Sparkles size={25} />
                </div>

                <p className="welcome-eyebrow">
                  YOUR AI COMPANION
                </p>

                <h1>
                  How can I help
                  <br />
                  <span>you today?</span>
                </h1>

                <p className="welcome-description">
                  Ask a question, explore an idea, or
                  simply start a conversation. I'm here
                  whenever you need me.
                </p>
              </div>
            ) : (
              messages.map((msg, index) => {
                const isUser = msg.sender === "You";

                return (
                  <div
                    className={`message-row ${
                      isUser
                        ? "message-row-user"
                        : "message-row-joi"
                    }`}
                    key={`${index}-${msg.sender}`}
                  >
                    {!isUser && (
                      <div className="message-avatar">
                        <Sparkles size={15} />
                      </div>
                    )}

                    <div
                      className={`message ${
                        isUser ? "user-message" : "joi-message"
                      } ${msg.isError ? "message-error" : ""}`}
                    >
                      <span className="message-sender">
                        {isUser ? "You" : "JOI"}
                      </span>

                      <div className="message-content">
                        {renderMessageContent(msg)}
                      </div>

                      {!isUser && !msg.isError && (
                        <>
                          {renderPendingActions(msg, index)}

                          {assistantPreferences.voiceResponses && (
                            <button
                              type="button"
                              className="chat-speak-button"
                              onClick={() => handleSpeak(msg.text)}
                              title="Listen to JOI's response"
                              aria-label="Listen to JOI's response"
                            >
                              <Volume2 size={16} />
                              <span>Listen</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {loading && (
              <div className="message-row message-row-joi">
                <div className="message-avatar">
                  <Sparkles size={15} />
                </div>

                <div className="message joi-message typing-message">
                  <span className="message-sender">JOI</span>

                  <div
                    className="typing-indicator"
                    aria-label="JOI is thinking"
                  >
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </section>

        <div className="chat-composer-area">
          {voiceError && (
            <p className="chat-voice-error" role="alert">
              {voiceError}
            </p>
          )}

          <form className="message-form" onSubmit={sendMessage}>
            <textarea
              ref={textareaRef}
              className="message-textarea"
              placeholder={
                isListening
                  ? "Listening to your voice..."
                  : "Message JOI..."
              }
              aria-label="Write a message to JOI"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              disabled={loading}
              rows={1}
            />

            <div className="chat-voice-controls">
              <button
                type="button"
                className={`chat-mic-button ${
                  isListening ? "is-listening" : ""
                }`}
                onClick={handleVoiceToggle}
                disabled={loading}
                aria-label={
                  isListening
                    ? "Stop voice input"
                    : "Start voice input"
                }
                title={
                  isListening ? "Stop listening" : "Speak to JOI"
                }
              >
                {isListening ? (
                  <MicOff size={19} />
                ) : (
                  <Mic size={19} />
                )}
              </button>

              <button
                type="button"
                className="chat-mic-button"
                onClick={stopSpeaking}
                aria-label="Stop speaking"
                title="Stop JOI speaking"
              >
                <VolumeX size={19} />
              </button>
            </div>

            <button
              className="send-message-button"
              type="submit"
              disabled={loading || !message.trim()}
              aria-label="Send message"
              title="Send message"
            >
              <Send size={18} />
            </button>
          </form>

          <p className="disclaimer">
            JOI can make mistakes. Verify important information.
          </p>
        </div>
      </main>
    </div>
  );
}
