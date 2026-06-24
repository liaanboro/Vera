import React, { useState } from 'react';
import { Copy, ThumbsUp, ThumbsDown, RotateCw, Share, MoreHorizontal, Check, Volume2, Square, Download } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const CodeBlock = ({ node, inline, className, children, ...props }) => {
  const match = /language-(\w+)/.exec(className || '');
  const language = match ? match[1] : '';
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(String(children).replace(/\n$/, ''));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!inline && match) {
    return (
      <div className="code-block-container">
        <div className="code-block-header">
          <span className="code-language">{language}</span>
          <button className="code-copy-btn" onClick={handleCopy}>
            {copied ? <><Check size={14} /> Copied!</> : <><Copy size={14} /> Copy code</>}
          </button>
        </div>
        <SyntaxHighlighter
          style={vscDarkPlus}
          language={language}
          PreTag="div"
          customStyle={{ margin: 0, borderRadius: '0 0 8px 8px', fontSize: '14px' }}
          {...props}
        >
          {String(children).replace(/\n$/, '')}
        </SyntaxHighlighter>
      </div>
    );
  }
  return (
    <code className={className} {...props}>
      {children}
    </code>
  );
};

const Message = ({ id, text, isUser, image, generatedImage, generatedVideo, onEditSubmit, playTTS, onRegenerate }) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [feedback, setFeedback] = useState(null); // 'like', 'dislike', or null
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(text || '');

  const handleSpeak = () => {
    if (isSpeaking) {
      // Assuming calling playTTS with empty text stops current playback
      if (playTTS) playTTS('', null, null);
      setIsSpeaking(false);
    } else {
      if (playTTS) {
        playTTS(
          text, 
          () => setIsSpeaking(true), 
          () => setIsSpeaking(false)
        );
      }
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleEditSave = () => {
    if (editValue.trim() && editValue !== text && onEditSubmit) {
      onEditSubmit(id, editValue);
    }
    setIsEditing(false);
  };

  if (isUser) {
    if (isEditing) {
      return (
        <div className="message-wrapper">
          <div className="message-inner user-message" style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
            <div className="edit-container" style={{ width: '100%', maxWidth: '70%', backgroundColor: 'var(--bg-input)', borderRadius: '24px', padding: '16px' }}>
              <textarea 
                className="input-field"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                style={{ width: '100%', minHeight: '60px', outline: 'none' }}
                autoFocus
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button 
                  onClick={() => { setIsEditing(false); setEditValue(text); }}
                  style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-primary)', padding: '8px 16px', borderRadius: '16px', border: 'none', cursor: 'pointer', fontSize: '14px', fontWeight: '500' }}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleEditSave}
                  style={{ backgroundColor: '#fff', color: '#000', padding: '8px 16px', borderRadius: '16px', border: 'none', cursor: 'pointer', fontSize: '14px', fontWeight: '500' }}
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="message-wrapper">
        <div className="message-inner user-message">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', maxWidth: '70%' }}>
            {image && <img src={image} alt="User uploaded" style={{ maxWidth: '100%', borderRadius: '8px', marginBottom: text ? '8px' : '0' }} />}
            {text && <div className="message-bubble">{text}</div>}
            
            <div className="user-actions" style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
              <button className="icon-btn" onClick={handleCopy} title="Copy" style={{ padding: '4px' }}>
                {isCopied ? <Check size={14} /> : <Copy size={14} />}
              </button>
              <button className="icon-btn" onClick={() => setIsEditing(true)} title="Edit" style={{ padding: '4px' }}>
                <svg xmlns="http://www.svg.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="message-wrapper ai-message">
      <div className="message-inner ai-message">
        <div className="ai-message-content markdown-body">
          {generatedImage && (
            <div style={{ marginBottom: '16px', position: 'relative', display: 'inline-block' }}>
              <img src={generatedImage} alt="Generated by AI" style={{ maxWidth: '100%', borderRadius: '8px', display: 'block' }} />
              <button 
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = generatedImage;
                  a.download = `vera-image-${Date.now()}.png`;
                  a.click();
                }}
                title="Download image"
                style={{
                  position: 'absolute',
                  bottom: '8px',
                  right: '8px',
                  backgroundColor: 'rgba(0, 0, 0, 0.6)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  backdropFilter: 'blur(4px)'
                }}
              >
                <Download size={16} />
              </button>
            </div>
          )}
          {generatedVideo && (
            <div style={{ marginBottom: '16px', position: 'relative', display: 'inline-block' }}>
              <video src={generatedVideo} autoPlay loop muted playsInline controls style={{ maxWidth: '100%', borderRadius: '8px', display: 'block' }} />
              <button 
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = generatedVideo;
                  a.download = `vera-video-${Date.now()}.mp4`;
                  a.click();
                }}
                title="Download video"
                style={{
                  position: 'absolute',
                  bottom: '8px',
                  right: '8px',
                  backgroundColor: 'rgba(0, 0, 0, 0.6)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  backdropFilter: 'blur(4px)'
                }}
              >
                <Download size={16} />
              </button>
            </div>
          )}
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code: CodeBlock,
            }}
          >
            {text}
          </ReactMarkdown>
        </div>
      </div>
      <div className="message-inner" style={{ marginTop: '4px' }}>
        <div className="ai-actions">
          <button className="icon-btn" onClick={handleSpeak} title="Read Aloud">
            {isSpeaking ? <Square size={16} fill="currentColor" /> : <Volume2 size={16} />}
          </button>
          <button className="icon-btn" onClick={handleCopy} title="Copy">
            {isCopied ? <Check size={16} /> : <Copy size={16} />}
          </button>
          <button 
            className="icon-btn" 
            onClick={() => setFeedback(feedback === 'like' ? null : 'like')} 
            title="Good response"
            style={{ color: feedback === 'like' ? '#fff' : '' }}
          >
            <ThumbsUp size={16} fill={feedback === 'like' ? 'currentColor' : 'none'} />
          </button>
          <button 
            className="icon-btn" 
            onClick={() => setFeedback(feedback === 'dislike' ? null : 'dislike')} 
            title="Bad response"
            style={{ color: feedback === 'dislike' ? '#fff' : '' }}
          >
            <ThumbsDown size={16} fill={feedback === 'dislike' ? 'currentColor' : 'none'} />
          </button>
          <button className="icon-btn" title="Regenerate" onClick={() => onRegenerate && onRegenerate(id)}>
            <RotateCw size={16} />
          </button>
          <button className="icon-btn" title="More">
            <MoreHorizontal size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default Message;
