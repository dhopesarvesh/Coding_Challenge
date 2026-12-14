import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, BadgeCheck, Check,
  ChevronDown, ChevronRight, CircleUserRound, Eye, EyeOff, KeyRound, LogOut,
  MapPin, Menu, Plus, Search, ShieldCheck, Star, Store, Users, X
} from 'lucide-react';

const api = async (url, options = {}) => {
  const response = await fetch(`/api${url}`, {
    credentials: 'include',
    ...options,
    headers: options.body instanceof FormData
      ? options.headers
      : { 'Content-Type': 'application/json', ...options.headers }
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const validationMessage = data?.details?.map(({ field, message }) => `${field}: ${message}`).join(' · ');
    const error = new Error(validationMessage || data?.error || 'Something went wrong.');
    error.details = data?.details;
    throw error;
  }
  return data;
};

const roleTitles = { admin: 'Administrator', user: 'Member', owner: 'Store owner' };
const roleLabels = { admin: 'Admin', user: 'Normal user', owner: 'Store owner' };
const initialForm = { name: '', email: '', address: '', password: '' };
const passwordHint = '8–16 characters, including an uppercase letter and a special character.';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login');

  useEffect(() => {
    api('/auth/me').then(({ user: current }) => setUser(current)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const onAuth = (current) => setUser(current);
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
    setAuthMode('login');
  };

  if (loading) return <div className="loading-screen"><div className="loader" /><span>Getting your workspace ready…</span></div>;
  if (!user) return <AuthPage mode={authMode} setMode={setAuthMode} onAuth={onAuth} />;
  return <Workspace user={user} onLogout={logout} />;
}

function AuthPage({ mode, setMode, onAuth }) {
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { user } = await api(mode === 'login' ? '/auth/login' : '/auth/register', {
        method: 'POST',
        body: JSON.stringify(form)
      });
      onAuth(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-brand">
        <div className="brand-lockup"><div className="brand-mark"><Store size={21} /></div><span>storefront</span></div>
        <div className="brand-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A better way to find your next favorite</div>
          <h1>Good places.<br /><span>Honest ratings.</span></h1>
          <p>Discover stores people love, and share the places that make your neighborhood feel like home.</p>
        </div>
        <div className="brand-footer"><span>Thoughtful ratings, stronger communities.</span><span>© 2026 Storefront</span></div>
        <div className="brand-orb orb-one" /><div className="brand-orb orb-two" />
      </section>
      <section className="auth-panel">
        <div className="auth-topline">Already part of the community? <button className="text-button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create account' : 'Sign in'}</button></div>
        <div className="auth-card">
          <div className="auth-icon"><ShieldCheck size={23} /></div>
          <div className="section-kicker">WELCOME {mode === 'login' ? 'BACK' : 'ABOARD'}</div>
          <h2>{mode === 'login' ? 'Sign in to your account' : 'Create your account'}</h2>
          <p className="auth-subtitle">{mode === 'login' ? 'Your next great local find is just around the corner.' : 'Join the community and start discovering.'}</p>
          {error && <div className="alert alert-error">{error}</div>}
          <form onSubmit={submit} className="form-stack">
            {mode === 'register' && <>
              <Field label="Full name" icon={<CircleUserRound size={17} />} value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder="At least 20 characters" minLength={20} maxLength={60} required />
              <Field label="Address" icon={<MapPin size={17} />} value={form.address} onChange={(address) => setForm({ ...form, address })} placeholder="Your home or mailing address" maxLength={400} required />
            </>}
            <Field label="Email address" icon={<CircleUserRound size={17} />} value={form.email} onChange={(email) => setForm({ ...form, email })} placeholder="you@example.com" type="email" required />
            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-wrap"><KeyRound size={17} /><input id="auth-password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" minLength={mode === 'register' ? 8 : undefined} maxLength={16} pattern={mode === 'register' ? '(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,16}' : undefined} required /><button type="button" className="input-action" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
              {mode === 'register' && <span className="field-hint">{passwordHint}</span>}
            </div>
            <button className="button button-primary button-wide auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}<ChevronRight size={17} /></button>
          </form>
          {mode === 'login' && <div className="secure-note"><BadgeCheck size={15} /> Secure access for every role</div>}
          {mode === 'register' && <p className="terms-note">By creating an account, you agree to be a kind and constructive community member.</p>}
        </div>
      </section>
    </main>
  );
}

function Field({ label, icon, value, onChange, placeholder, type = 'text', ...props }) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, '-');
  return <div className="field"><label htmlFor={id}>{label}</label><div className="input-wrap">{icon}<input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} {...props} /></div></div>;
}

function Workspace({ user, onLogout }) {
  const [tab, setTab] = useState(user.role === 'admin' ? 'overview' : user.role === 'owner' ? 'my-stores' : 'discover');
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const nav = user.role === 'admin'
    ? [{ id: 'overview', label: 'Overview', icon: Activity }, { id: 'stores', label: 'Stores', icon: Store }, { id: 'people', label: 'People', icon: Users }]
    : user.role === 'owner'
      ? [{ id: 'my-stores', label: 'My stores', icon: Store }]
      : [{ id: 'discover', label: 'Discover stores', icon: Search }];

  const switchTab = (next) => { setTab(next); setMobileMenu(false); };
  const active = nav.find((item) => item.id === tab);
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup sidebar-brand"><div className="brand-mark"><Store size={19} /></div><span>storefront</span></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav">
          {nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => switchTab(id)} className={`nav-item ${tab === id ? 'nav-active' : ''}`}><Icon size={18} /><span>{label}</span>{tab === id && <span className="nav-indicator" />}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-glyph"><Star size={16} fill="currentColor" /></div><strong>Good things grow locally.</strong><span>Your ratings help people find their new favorite.</span></div>
          <button className="user-mini" onClick={() => setProfileOpen(true)} aria-label="Open profile and password settings"><div className="avatar">{user.name[0]}</div><span className="user-mini-copy"><strong>{user.name}</strong><small>{roleTitles[user.role]}</small></span><ChevronDown size={16} /></button>
        </div>
      </aside>
      {mobileMenu && <button className="mobile-backdrop" onClick={() => setMobileMenu(false)} aria-label="Close menu" />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="menu-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle menu"><Menu size={20} /></button><div className="breadcrumb">Workspace <ChevronRight size={14} /> <strong>{active?.label || 'Overview'}</strong></div></div>
          <div className="topbar-right"><span className="date-stamp">{new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}</span><div className="topbar-divider" /><button className="top-user" onClick={() => setProfileOpen(true)} aria-label="Open profile and password settings"><div className="avatar avatar-small">{user.name[0]}</div><span>{user.name}</span><ChevronDown size={15} /></button><button className="icon-button logout-button" title="Sign out" onClick={onLogout}><LogOut size={17} /></button></div>
        </header>
        <div className="page-content">
          {user.role === 'admin' && <AdminDashboard tab={tab} switchTab={switchTab} />}
          {user.role === 'user' && <UserDashboard />}
          {user.role === 'owner' && <OwnerDashboard />}
        </div>
      </main>
      {profileOpen && <ProfileDialog user={user} onClose={() => setProfileOpen(false)} />}
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><div className="section-kicker">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function AdminDashboard({ tab, switchTab }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const loadSummary = useCallback(async () => {
    try { setSummary(await api('/admin/summary')); } catch (err) { setError(err.message); }
  }, []);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  return <>
    {tab === 'overview' && <AdminOverview summary={summary} error={error} switchTab={switchTab} />}
    {tab === 'stores' && <AdminStores onChanged={loadSummary} />}
    {tab === 'people' && <AdminPeople onChanged={loadSummary} />}
  </>;
}

function AdminOverview({ summary, error, switchTab }) {
  return <>
    <PageHeading eyebrow="YOUR PLATFORM AT A GLANCE" title="Good morning, admin." description="Here’s what’s happening across your local community." action={<div className="live-pill"><span /> Live overview</div>} />
    {error && <div className="alert alert-error">{error}</div>}
    <div className="stats-grid">
      <StatCard label="Total users" value={summary?.users ?? '—'} icon={Users} tint="lavender" note="Community members" />
      <StatCard label="Registered stores" value={summary?.stores ?? '—'} icon={Store} tint="mint" note="Local businesses" />
      <StatCard label="Ratings submitted" value={summary?.ratings ?? '—'} icon={Star} tint="peach" note="Community feedback" />
    </div>
    <section className="panel overview-panel">
      <div className="panel-heading"><div><span className="section-kicker">QUICK ACTIONS</span><h2>Keep your community growing</h2></div><span className="panel-heading-icon"><Activity size={18} /></span></div>
      <p className="panel-description">Add a new business or invite someone to join your platform.</p>
      <div className="quick-actions">
        <button className="quick-action" onClick={() => switchTab('stores')}><div className="action-icon action-store"><Store size={20} /></div><span><strong>Add a store</strong><small>Bring a local business on board</small></span><ChevronRight size={18} /></button>
        <button className="quick-action" onClick={() => switchTab('people')}><div className="action-icon action-users"><Users size={20} /></div><span><strong>Add a user</strong><small>Invite a member or store owner</small></span><ChevronRight size={18} /></button>
      </div>
    </section>
    <div className="admin-note"><div className="note-icon"><ShieldCheck size={18} /></div><span><strong>Your platform, your people.</strong> Manage members, stores, and store owners from one place.</span></div>
  </>;
}

function StatCard({ label, value, icon: Icon, tint, note }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tint}`}><Icon size={19} /></span></div><strong className="stat-value">{value}</strong><span className="stat-note">{note}</span></article>;
}

function UserDashboard() {
  const [stores, setStores] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');

  const load = useCallback(async (term) => {
    try { setStores((await api(`/stores?search=${encodeURIComponent(term)}`)).stores); setError(''); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => load(search), 250);
    return () => clearTimeout(timer);
  }, [search, load]);
  const rate = async (storeId, rating, comment, files) => {
    setSaving(storeId);
    try {
      const form = new FormData();
      form.append('rating', String(rating));
      form.append('comment', comment);
      files.forEach((file) => form.append('attachments', file));
      await api(`/stores/${storeId}/rating`, { method: 'PUT', body: form });
      await load(search);
    }
    catch (err) { setError(err.message); throw err; }
    finally { setSaving(''); }
  };
  const deleteAttachment = async (storeId, attachmentId) => {
    setSaving(storeId);
    try {
      await api(`/stores/${storeId}/rating/attachments/${attachmentId}`, { method: 'DELETE' });
      await load(search);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setSaving('');
    }
  };
  const visibleStores = useMemo(() => {
    const result = stores.filter((store) => (
      ratingFilter === 'all'
      || (ratingFilter === 'rated' && store.user_rating)
      || (ratingFilter === 'unrated' && !store.user_rating)
    ));
    return result.sort((first, second) => {
      if (sortBy === 'rating') return Number(second.average_rating) - Number(first.average_rating) || first.name.localeCompare(second.name);
      if (sortBy === 'popular') return Number(second.rating_count) - Number(first.rating_count) || first.name.localeCompare(second.name);
      return first.name.localeCompare(second.name);
    });
  }, [stores, ratingFilter, sortBy]);

  return <>
    <PageHeading eyebrow="FIND YOUR NEXT FAVORITE" title="Discover local stores." description="Real places, rated by people who know them." />
    <div className="discover-toolbar discover-toolbar-expanded">
      <div className="search-field"><Search size={18} /><input placeholder="Search by store name or address…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="dashboard-filters">
        <select className="filter-input" aria-label="Filter stores by rating status" value={ratingFilter} onChange={(event) => setRatingFilter(event.target.value)}><option value="all">All stores</option><option value="unrated">Not rated by me</option><option value="rated">Rated by me</option></select>
        <select className="filter-input" aria-label="Sort stores" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="name">Name A–Z</option><option value="rating">Top rated</option><option value="popular">Most rated</option></select>
        <span className="result-count">{visibleStores.length} {visibleStores.length === 1 ? 'store' : 'stores'}</span>
      </div>
    </div>
    {error && <div className="alert alert-error">{error}</div>}
    {loading ? <div className="loading-inline"><div className="loader" /> Loading stores…</div> : visibleStores.length ? <div className="store-grid">{visibleStores.map((store, index) => <StoreCard key={store.id} store={store} index={index} saving={saving === store.id} onRate={rate} onDeleteAttachment={deleteAttachment} />)}</div> : <EmptyState icon={Store} title={search || ratingFilter !== 'all' ? 'No stores match these filters' : 'Your neighborhood is getting ready'} message={search || ratingFilter !== 'all' ? 'Try changing your search or filters.' : 'There are no stores here yet. Check back soon.'} />}
  </>;
}

function StoreCard({ store, index, saving, onRate, onDeleteAttachment }) {
  const [rating, setRating] = useState(Number(store.user_rating) || 0);
  const [comment, setComment] = useState(store.user_comment || '');
  const [commentSaved, setCommentSaved] = useState(false);
  const [files, setFiles] = useState([]);
  const [formError, setFormError] = useState('');
  const maxBytes = 20 * 1024 * 1024;
  const savedAttachments = store.user_attachments || [];

  useEffect(() => {
    setRating(Number(store.user_rating) || 0);
    setComment(store.user_comment || '');
    setFiles([]);
    setFormError('');
    setCommentSaved(false);
  }, [store.id]);

  const selectFiles = (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = '';
    if (selectedFiles.length + files.length > 10) {
      setFormError('Choose up to 10 new attachments at a time.');
      return;
    }
    const total = Number(store.user_attachments_bytes || 0)
      + files.reduce((size, file) => size + file.size, 0)
      + selectedFiles.reduce((size, file) => size + file.size, 0);
    if (total > maxBytes) {
      setFormError('All attachments together must be 20 MB or smaller per rating.');
      return;
    }
    setFormError('');
    setFiles((current) => [...current, ...selectedFiles]);
  };

  const submitRating = async () => {
    setFormError('');
    try {
      await onRate(store.id, rating, comment, files);
      setComment('');
      setFiles([]);
      setCommentSaved(true);
    } catch (error) {
      setFormError(error.message);
    }
  };

  const removeAttachment = async (attachmentId) => {
    setFormError('');
    try {
      await onDeleteAttachment(store.id, attachmentId);
    } catch (error) {
      setFormError(error.message);
    }
  };

  const removeSelectedFile = (fileIndex) => {
    setFiles((current) => current.filter((_file, index) => index !== fileIndex));
    setFormError('');
  };

  return <article className="store-card" style={{ animationDelay: `${index * 45}ms` }}>
    <div className="store-card-top"><div className={`store-illustration illustration-${index % 4}`}><Store size={25} /></div><div className="rating-summary"><Star size={15} fill="#e9a845" stroke="#e9a845" /><strong>{Number(store.average_rating).toFixed(1)}</strong><span>({store.rating_count})</span></div></div>
    <h3>{store.name}</h3><div className="store-address"><MapPin size={15} /><span>{store.address || 'Address not provided'}</span></div>
    <div className="your-rating"><span>Your rating</span>{store.user_rating ? <span className="rated-label"><Check size={14} /> Rated {store.user_rating}/5</span> : <span className="unrated-label">Be the first to rate</span>}</div>
    <div className={`rating-picker ${saving ? 'rating-disabled' : ''}`} aria-label={`Rate ${store.name}`}>
      {[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} title={`${value} ${value === 1 ? 'star' : 'stars'}`} disabled={saving} onClick={() => setRating(value)} aria-label={`Rate ${value} out of 5`} aria-pressed={rating === value}><Star size={21} fill={rating >= value ? '#e9a845' : 'transparent'} stroke={rating >= value ? '#e9a845' : '#c5cbd6'} /></button>)}
    </div>
    <span className="rating-instruction">{saving ? 'Saving your rating…' : 'Choose a star rating, then add an optional comment or attachments.'}</span>
    <label className="comment-label" htmlFor={`rating-comment-${store.id}`}>Comment <span>Optional</span></label>
    <textarea id={`rating-comment-${store.id}`} className="rating-comment" maxLength={2000} rows={3} placeholder="Share a helpful detail about your experience…" value={comment} onChange={(event) => { setComment(event.target.value); setCommentSaved(false); }} disabled={saving} />
    {commentSaved && <span className="comment-save-note" role="status">Comment saved. The editor is clear.</span>}
    {savedAttachments.length > 0 && <div className="attachment-section"><span className="attachment-section-title">Your attachments</span><RatingAttachmentList attachments={savedAttachments} onRemove={(id) => removeAttachment(id)} disabled={saving} /></div>}
    {files.length > 0 && <div className="selected-files">{files.map((file, fileIndex) => <div className="selected-file" key={`${file.name}-${file.lastModified}-${fileIndex}`}><span>{file.name} · {formatFileSize(file.size)}</span><button type="button" onClick={() => removeSelectedFile(fileIndex)} disabled={saving} aria-label={`Remove ${file.name}`}><X size={14} /></button></div>)}</div>}
    <div className="rating-submit-row">
      <label className={`attachment-button ${saving ? 'attachment-button-disabled' : ''}`} htmlFor={`rating-files-${store.id}`}>Add files<input id={`rating-files-${store.id}`} type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime,application/pdf" multiple onChange={selectFiles} disabled={saving} /></label>
      <button className="button button-primary rating-submit" type="button" disabled={saving || !rating} onClick={submitRating}>{saving ? 'Saving…' : store.user_rating ? 'Update rating' : 'Submit rating'}</button>
    </div>
    {formError && <div className="alert alert-error rating-form-error">{formError}</div>}
    <span className="attachment-hint">Images, videos, and PDFs · 20 MB total per rating</span>
    {store.user_rating_id && <RatingConversation ratingId={store.user_rating_id} messages={store.user_messages || []} currentRole="user" />}
  </article>;
}

function formatFileSize(size) {
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function RatingAttachmentList({ attachments = [], onRemove, disabled = false }) {
  if (!attachments.length) return null;
  return <div className="rating-attachments">{attachments.map((attachment) => {
    const url = `/api/ratings/attachments/${attachment.id}`;
    return <div className="rating-attachment" key={attachment.id}>
      {attachment.mimeType.startsWith('image/')
        ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={attachment.name} loading="lazy" /></a>
        : attachment.mimeType.startsWith('video/')
          ? <video src={url} controls preload="metadata" />
          : <a className="pdf-attachment" href={url} target="_blank" rel="noreferrer"><span>PDF</span>{attachment.name}</a>}
      <div className="attachment-caption"><span title={attachment.name}>{attachment.name} · {formatFileSize(attachment.sizeBytes)}</span>{onRemove && <button type="button" onClick={() => onRemove(attachment.id)} disabled={disabled}>Remove</button>}</div>
    </div>;
  })}</div>;
}

function RatingConversation({ ratingId, messages = [], currentRole, onSent }) {
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState(messages);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => setThread(messages), [messages]);
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const data = await api(`/ratings/${ratingId}/messages`);
        if (active) {
          setThread(data.messages);
          setError('');
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    };
    refresh();
    const interval = window.setInterval(refresh, 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [open, ratingId]);

  const send = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    setError('');
    try {
      const { message } = await api(`/ratings/${ratingId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body })
      });
      setThread((current) => [...current, message]);
      setDraft('');
      if (onSent) await onSent();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const title = thread.length
    ? `Conversation · ${thread.length}`
    : currentRole === 'owner' ? 'Reply to this review' : 'Message the store owner';
  return <section className="rating-conversation">
    <button type="button" className="conversation-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <span>{title}</span><ChevronDown size={15} className={open ? 'conversation-chevron-open' : ''} />
    </button>
    {open && <div className="conversation-body">
      {thread.length ? <div className="conversation-messages">{thread.map((message) => {
        const ownMessage = message.senderRole === currentRole;
        return <div className={`conversation-message ${ownMessage ? 'conversation-message-own' : ''}`} key={message.id}>
          <div className="conversation-message-meta"><strong>{ownMessage ? 'You' : message.senderName}</strong><time>{new Date(message.createdAt).toLocaleString()}</time></div>
          <p>{message.body}</p>
        </div>;
      })}</div> : <p className="conversation-empty">Send a message to discuss this rating with the {currentRole === 'owner' ? 'reviewer' : 'store owner'}.</p>}
      {error && <div className="alert alert-error conversation-error">{error}</div>}
      <form className="conversation-compose" onSubmit={send}>
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={2} placeholder="Write a message…" aria-label="Message" disabled={sending} />
        <button className="button button-primary" type="submit" disabled={sending || !draft.trim()}>{sending ? 'Sending…' : 'Send'}</button>
      </form>
    </div>}
  </section>;
}

function OwnerDashboard() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const load = useCallback(async () => {
    try {
      setStores((await api('/owner/dashboard')).stores);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);
  const visibleStores = useMemo(() => {
    const query = search.trim().toLowerCase();
    return stores.map((store) => {
      const storeMatches = `${store.name} ${store.address || ''}`.toLowerCase().includes(query);
      const submissions = store.submissions.filter((submission) => {
        const ratingMatches = ratingFilter === 'all' || String(submission.rating) === ratingFilter;
        const conversationText = (submission.messages || []).map((message) => message.body).join(' ');
        const reviewMatches = !query || storeMatches
          || `${submission.userName} ${submission.comment || ''} ${conversationText}`.toLowerCase().includes(query);
        return ratingMatches && reviewMatches;
      }).sort((first, second) => {
        if (sortBy === 'oldest') return new Date(first.updatedAt) - new Date(second.updatedAt);
        if (sortBy === 'highest') return Number(second.rating) - Number(first.rating) || new Date(second.updatedAt) - new Date(first.updatedAt);
        if (sortBy === 'lowest') return Number(first.rating) - Number(second.rating) || new Date(second.updatedAt) - new Date(first.updatedAt);
        return new Date(second.updatedAt) - new Date(first.updatedAt);
      });
      const showEmptyStore = store.submissions.length === 0 && ratingFilter === 'all' && (!query || storeMatches);
      return submissions.length || showEmptyStore ? { ...store, visibleSubmissions: submissions } : null;
    }).filter(Boolean);
  }, [stores, search, ratingFilter, sortBy]);
  const visibleReviewCount = visibleStores.reduce((total, store) => total + store.visibleSubmissions.length, 0);
  return <>
    <PageHeading eyebrow="YOUR BUSINESS" title="Your store dashboard." description="Find reviews, follow up with customers, and see how your stores are doing." />
    <div className="owner-toolbar">
      <div className="search-filter owner-search"><Search size={16} /><input placeholder="Search stores, reviewers, comments…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      <select className="filter-input" aria-label="Filter by rating" value={ratingFilter} onChange={(event) => setRatingFilter(event.target.value)}><option value="all">All ratings</option><option value="5">5 stars</option><option value="4">4 stars</option><option value="3">3 stars</option><option value="2">2 stars</option><option value="1">1 star</option></select>
      <select className="filter-input" aria-label="Sort reviews" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="highest">Highest rated</option><option value="lowest">Lowest rated</option></select>
      <span className="result-count">{visibleReviewCount} {visibleReviewCount === 1 ? 'review' : 'reviews'} · {visibleStores.length} {visibleStores.length === 1 ? 'store' : 'stores'}</span>
    </div>
    {error && <div className="alert alert-error">{error}</div>}
    {loading ? <div className="loading-inline"><div className="loader" /> Loading your stores…</div> : visibleStores.length ? <div className="owner-stores">{visibleStores.map((store) => <section key={store.id} className="panel owner-store-panel">
      <div className="owner-store-heading"><div className="owner-store-symbol"><Store size={22} /></div><div><h2>{store.name}</h2><span><MapPin size={14} />{store.address || 'Address not provided'}</span></div></div>
      <div className="owner-stats"><div><Star size={17} fill="#e9a845" stroke="#e9a845" /><strong>{Number(store.average_rating).toFixed(1)}</strong><span>Average rating</span></div><div><Users size={17} /><strong>{store.rating_count}</strong><span>Ratings received</span></div></div>
      <div className="table-section-heading"><div><h3>Customer ratings</h3><span>Feedback shared by your customers</span></div><span className="count-chip">{store.visibleSubmissions.length}</span></div>
      {store.visibleSubmissions.length ? <div className="submission-list">{store.visibleSubmissions.map((submission, index) => <div className="submission-thread" key={`${submission.userName}-${submission.updatedAt}-${index}`}><div className="submission-row"><div className="avatar avatar-submission">{submission.userName?.[0] || '?'}</div><div className="submission-name"><strong>{submission.userName}</strong><span>{new Date(submission.updatedAt).toLocaleDateString()}</span>{submission.comment && <p className="submission-comment">{submission.comment}</p>}{submission.attachments?.length > 0 && <RatingAttachmentList attachments={submission.attachments} />}</div><span className="submission-rating"><Star size={15} fill="#e9a845" stroke="#e9a845" /> {submission.rating}.0</span></div><RatingConversation ratingId={submission.ratingId} messages={submission.messages || []} currentRole="owner" onSent={load} /></div>)}</div> : <EmptyState icon={Star} title="No ratings yet" message="No customers have rated this store yet." />}
    </section>)}</div> : stores.length ? <EmptyState icon={Search} title="No reviews match these filters" message="Try a different search or rating filter." /> : <EmptyState icon={Store} title="No store linked to your account" message="Ask your administrator to assign your account to a store." />}
  </>;
}

function AdminStores({ onChanged }) {
  const [stores, setStores] = useState([]);
  const [owners, setOwners] = useState([]);
  const [search, setSearch] = useState({ name: '', email: '', address: '' });
  const [sort, setSort] = useState({ field: 'name', direction: 'asc' });
  const [modal, setModal] = useState(false);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const params = new URLSearchParams({ ...search, sort: sort.field, direction: sort.direction });
    try { const data = await api(`/admin/stores?${params}`); setStores(data.stores); setOwners(data.owners); setError(''); }
    catch (err) { setError(err.message); }
  }, [search, sort]);
  useEffect(() => { load(); }, [load]);
  const createStore = async (form) => {
    setBusy(true);
    try { await api('/admin/stores', { method: 'POST', body: JSON.stringify(form) }); setModal(false); await load(); onChanged(); }
    catch (err) { setError(err.message); throw err; }
    finally { setBusy(false); }
  };
  const assignOwner = async (storeId, ownerUserId) => {
    setBusy(true);
    try {
      const { store } = await api(`/admin/stores/${storeId}/owner`, {
        method: 'PUT',
        body: JSON.stringify({ ownerUserId })
      });
      setSelected(store);
      await load();
      return store;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setBusy(false);
    }
  };
  const changeSort = (field) => setSort((old) => ({ field, direction: old.field === field && old.direction === 'asc' ? 'desc' : 'asc' }));
  return <>
    <PageHeading eyebrow="THE LOCAL LINEUP" title="Manage stores." description="Keep the businesses in your community up to date." action={<button className="button button-primary" onClick={() => setModal(true)}><Plus size={17} /> Add store</button>} />
    {error && <div className="alert alert-error">{error}</div>}
    <section className="panel data-panel">
      <div className="data-toolbar"><div><h2>Registered stores</h2><span>{stores.length} {stores.length === 1 ? 'business' : 'businesses'} on your platform</span></div><SearchFilter placeholder="Search stores…" value={search.name} onChange={(value) => setSearch({ ...search, name: value })} /></div>
      <div className="filter-row">
        <FilterInput placeholder="Filter by email" value={search.email} onChange={(email) => setSearch({ ...search, email })} />
        <FilterInput placeholder="Filter by address" value={search.address} onChange={(address) => setSearch({ ...search, address })} />
        <button className="filter-clear" onClick={() => setSearch({ name: '', email: '', address: '' })}>Clear filters</button>
      </div>
      <div className="table-scroll"><table><thead><tr><SortHeader field="name" sort={sort} onSort={changeSort}>Store</SortHeader><SortHeader field="email" sort={sort} onSort={changeSort}>Email</SortHeader><SortHeader field="address" sort={sort} onSort={changeSort}>Address</SortHeader><SortHeader field="rating" sort={sort} onSort={changeSort}>Rating</SortHeader><th>Store owner</th><th aria-label="Actions" /></tr></thead><tbody>
        {stores.map((store) => <tr key={store.id}><td><button className="table-name" onClick={() => setSelected(store)}><span className="table-avatar store-avatar"><Store size={16} /></span>{store.name}</button></td><td>{store.email}</td><td className="address-cell">{store.address || '—'}</td><td><span className="table-rating"><Star size={14} fill="#e9a845" stroke="#e9a845" />{Number(store.average_rating).toFixed(1)} <small>({store.rating_count})</small></span></td><td>{store.owner_name || <span className="muted">Unassigned</span>}</td><td><button className="row-action" aria-label={`View ${store.name}`} onClick={() => setSelected(store)}><ChevronRight size={17} /></button></td></tr>)}
      </tbody></table>{stores.length === 0 && <div className="table-empty"><Store size={22} /><span>No stores match those filters.</span></div>}</div>
    </section>
    {modal && <StoreDialog owners={owners} busy={busy} onClose={() => setModal(false)} onSubmit={createStore} />}
    {selected && <StoreDetails store={selected} owners={owners} busy={busy} onAssign={assignOwner} onClose={() => setSelected(null)} />}
  </>;
}

function AdminPeople({ onChanged }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState({ name: '', email: '', address: '', role: '' });
  const [sort, setSort] = useState({ field: 'name', direction: 'asc' });
  const [modal, setModal] = useState(false);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const params = new URLSearchParams({ ...search, sort: sort.field, direction: sort.direction });
    try { setUsers((await api(`/admin/users?${params}`)).users); setError(''); }
    catch (err) { setError(err.message); }
  }, [search, sort]);
  useEffect(() => { load(); }, [load]);
  const createUser = async (form) => {
    setBusy(true);
    try { await api('/admin/users', { method: 'POST', body: JSON.stringify(form) }); setModal(false); await load(); onChanged(); }
    catch (err) { setError(err.message); throw err; }
    finally { setBusy(false); }
  };
  const changeSort = (field) => setSort((old) => ({ field, direction: old.field === field && old.direction === 'asc' ? 'desc' : 'asc' }));
  if (selected) return <UserProfilePage person={selected} onBack={() => setSelected(null)} />;
  return <>
    <PageHeading eyebrow="YOUR COMMUNITY" title="Manage people." description="Members, store owners, and admins—all in one place." action={<button className="button button-primary" onClick={() => setModal(true)}><Plus size={17} /> Add user</button>} />
    {error && <div className="alert alert-error">{error}</div>}
    <section className="panel data-panel">
      <div className="data-toolbar"><div><h2>Platform users</h2><span>{users.length} accounts in your community</span></div><SearchFilter placeholder="Search users…" value={search.name} onChange={(name) => setSearch({ ...search, name })} /></div>
      <div className="filter-row">
        <FilterInput placeholder="Filter by email" value={search.email} onChange={(email) => setSearch({ ...search, email })} />
        <FilterInput placeholder="Filter by address" value={search.address} onChange={(address) => setSearch({ ...search, address })} />
        <select className="filter-input role-filter" value={search.role} onChange={(e) => setSearch({ ...search, role: e.target.value })}><option value="">All roles</option><option value="user">Normal user</option><option value="owner">Store owner</option><option value="admin">Admin</option></select>
        <button className="filter-clear" onClick={() => setSearch({ name: '', email: '', address: '', role: '' })}>Clear filters</button>
      </div>
      <div className="table-scroll"><table><thead><tr><SortHeader field="name" sort={sort} onSort={changeSort}>Name</SortHeader><SortHeader field="email" sort={sort} onSort={changeSort}>Email</SortHeader><SortHeader field="address" sort={sort} onSort={changeSort}>Address</SortHeader><SortHeader field="role" sort={sort} onSort={changeSort}>Role</SortHeader><th>Rating</th><th aria-label="Actions" /></tr></thead><tbody>
        {users.map((person) => <tr key={person.id}><td><button className="table-name" onClick={() => setSelected(person)}><span className={`table-avatar person-avatar role-${person.role}`}>{person.name[0]}</span>{person.name}</button></td><td>{person.email}</td><td className="address-cell">{person.address || '—'}</td><td><RoleBadge role={person.role} /></td><td>{person.role === 'owner' ? <span className="table-rating"><Star size={14} fill="#e9a845" stroke="#e9a845" />{Number(person.rating).toFixed(1)}</span> : <span className="muted">—</span>}</td><td><button className="row-action" aria-label={`View ${person.name}`} onClick={() => setSelected(person)}><ChevronRight size={17} /></button></td></tr>)}
      </tbody></table>{users.length === 0 && <div className="table-empty"><Users size={22} /><span>No people match those filters.</span></div>}</div>
    </section>
    {modal && <UserDialog busy={busy} onClose={() => setModal(false)} onSubmit={createUser} />}
  </>;
}

function SearchFilter({ placeholder, value, onChange }) {
  return <div className="search-filter"><Search size={16} /><input placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}
function FilterInput({ placeholder, value, onChange }) {
  return <input className="filter-input" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />;
}
function SortHeader({ field, sort, onSort, children }) {
  const active = sort.field === field;
  return <th><button className={`sort-button ${active ? 'sort-active' : ''}`} onClick={() => onSort(field)}>{children}{active ? sort.direction === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} /> : <ArrowUpDown size={13} />}</button></th>;
}
function RoleBadge({ role }) {
  return <span className={`role-badge role-badge-${role}`}><span />{roleLabels[role]}</span>;
}

function StoreDialog({ owners, busy, onClose, onSubmit }) {
  const [form, setForm] = useState({ name: '', email: '', address: '', ownerUserId: '' });
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    try { await onSubmit({ ...form, ownerUserId: form.ownerUserId || null }); }
    catch (err) { setError(err.message); }
  };
  return <Modal title="Add a store" subtitle="Bring a new local business onto the platform." onClose={onClose}>
    {error && <div className="alert alert-error">{error}</div>}
    <form className="form-stack modal-form" onSubmit={submit}>
      <Field label="Store name" value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder="20–60 characters" minLength={20} maxLength={60} required />
      <Field label="Store email" value={form.email} onChange={(email) => setForm({ ...form, email })} placeholder="hello@localstore.com" type="email" required />
      <Field label="Address" value={form.address} onChange={(address) => setForm({ ...form, address })} placeholder="Store address" maxLength={400} required />
      <div className="field"><label htmlFor="store-owner">Store owner <span className="optional">(optional)</span></label><select id="store-owner" className="select-input" value={form.ownerUserId} onChange={(e) => setForm({ ...form, ownerUserId: e.target.value })}><option value="">Assign later</option>{owners.map((owner) => <option value={owner.id} key={owner.id}>{owner.name}</option>)}</select>{owners.length === 0 && <span className="field-hint">Add a user with the Store Owner role first.</span>}</div>
      <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}><Plus size={16} />{busy ? 'Adding…' : 'Add store'}</button></div>
    </form>
  </Modal>;
}

function UserDialog({ busy, onClose, onSubmit }) {
  const [form, setForm] = useState({ ...initialForm, role: 'user' });
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    try { await onSubmit(form); } catch (err) { setError(err.message); }
  };
  return <Modal title="Add a user" subtitle="Create an account for someone in your community." onClose={onClose}>
    {error && <div className="alert alert-error">{error}</div>}
    <form className="form-stack modal-form" onSubmit={submit}>
      <Field label="Full name" value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder="20–60 characters" minLength={20} maxLength={60} required />
      <Field label="Email address" value={form.email} onChange={(email) => setForm({ ...form, email })} placeholder="name@example.com" type="email" required />
      <Field label="Address" value={form.address} onChange={(address) => setForm({ ...form, address })} placeholder="Home or mailing address" maxLength={400} required />
      <div className="field"><label htmlFor="new-user-role">Role</label><select id="new-user-role" className="select-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="user">Normal user</option><option value="owner">Store owner</option><option value="admin">Administrator</option></select></div>
      <div className="field"><label htmlFor="new-user-password">Temporary password</label><input id="new-user-password" className="plain-input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={8} maxLength={16} pattern="(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,16}" required /><span className="field-hint">{passwordHint}</span></div>
      <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}><Plus size={16} />{busy ? 'Creating…' : 'Create user'}</button></div>
    </form>
  </Modal>;
}

function UserProfilePage({ person, onBack }) {
  const [details, setDetails] = useState({ ...person, stores: person.stores || [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api(`/admin/users/${person.id}`)
      .then(({ user }) => setDetails(user))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [person.id]);
  return <>
    <PageHeading eyebrow="ACCOUNT PROFILE" title={details.name} description="Profile information for this platform account." action={<button className="button button-quiet" onClick={onBack}><ArrowLeft size={16} /> Back to people</button>} />
    {error && <div className="alert alert-error">{error}</div>}
    <section className="panel profile-page-panel">
      <div className="profile-page-identity"><div className={`profile-avatar role-${details.role}`}>{details.name[0]}</div><div><RoleBadge role={details.role} /><span>Platform account</span></div></div>
      <div className="profile-page-grid">
        <div><span>Full name</span><strong>{details.name}</strong></div>
        <div><span>Email address</span><strong>{details.email}</strong></div>
        <div><span>Role</span><strong>{roleLabels[details.role]}</strong></div>
        <div><span>Address</span><strong>{details.address || 'Not provided'}</strong></div>
      </div>
      {details.role === 'owner' && <div className="profile-owned-stores">
        <div className="table-section-heading"><div><h3>Owned stores</h3><span>Assigned businesses and their current ratings</span></div><span className="count-chip">{details.stores?.length || 0}</span></div>
        {loading && <div className="loading-inline"><div className="loader" /> Loading store details…</div>}
        {!loading && details.stores?.length ? details.stores.map((store) => <div className="owned-store-row" key={store.id}><span><Store size={15} />{store.name}</span><b><Star size={13} fill="#e9a845" stroke="#e9a845" />{Number(store.averageRating).toFixed(1)}</b></div>) : !loading && <span className="muted">No stores assigned yet.</span>}
      </div>}
    </section>
  </>;
}

function StoreDetails({ store, owners, busy, onAssign, onClose }) {
  const [ownerUserId, setOwnerUserId] = useState(store.owner_user_id || '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setOwnerUserId(store.owner_user_id || '');
    setSaved(false);
  }, [store.id, store.owner_user_id]);

  const saveOwner = async (event) => {
    event.preventDefault();
    setError('');
    setSaved(false);
    try {
      await onAssign(store.id, ownerUserId || null);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    }
  };

  return <Modal title="Store details" subtitle="Business information and customer feedback." onClose={onClose}>
    <div className="details-profile"><div className="store-illustration illustration-0"><Store size={25} /></div><div><h3>{store.name}</h3><span className="muted">{store.owner_name || 'No owner assigned'}</span></div></div>
    <DetailRow label="Email address" value={store.email} /><DetailRow label="Address" value={store.address || 'Not provided'} /><DetailRow label="Overall rating" value={`${Number(store.average_rating).toFixed(1)} out of 5 (${store.rating_count} ratings)`} />
    <form className="form-stack owner-assignment-form" onSubmit={saveOwner}>
      <div className="field"><label htmlFor="existing-store-owner">Assign store owner</label><select id="existing-store-owner" className="select-input" value={ownerUserId} onChange={(event) => { setOwnerUserId(event.target.value); setSaved(false); }}><option value="">Unassigned</option>{owners.map((owner) => <option value={owner.id} key={owner.id}>{owner.name}</option>)}</select></div>
      {error && <div className="alert alert-error">{error}</div>}
      {saved && <div className="alert alert-success"><Check size={16} />Store owner updated.</div>}
      <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Close</button><button className="button button-primary" disabled={busy || ownerUserId === (store.owner_user_id || '')}><Check size={16} />{busy ? 'Saving…' : 'Save owner'}</button></div>
    </form>
  </Modal>;
}

function DetailRow({ label, value }) {
  return <div className="detail-row"><span>{label}</span><strong>{value}</strong></div>;
}

function ProfileDialog({ user, onClose }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setError(''); setSuccess(''); setBusy(true);
    try {
      const result = await api('/auth/password', { method: 'PUT', body: JSON.stringify(form) });
      setSuccess(result.message);
      setForm({ currentPassword: '', newPassword: '' });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <Modal title="Your profile" subtitle="Your account details and password settings." onClose={onClose}>
    <div className="profile-modal">
      <div className="profile-modal-identity"><div className={`profile-avatar role-${user.role}`}>{user.name[0]}</div><div><h3>{user.name}</h3><RoleBadge role={user.role} /></div></div>
      <div className="profile-modal-details">
        <DetailRow label="Email address" value={user.email} />
        <DetailRow label="Role" value={roleLabels[user.role]} />
        <DetailRow label="Address" value={user.address || 'Not provided'} />
      </div>
      <section className="profile-password-section">
        <div className="profile-password-heading"><KeyRound size={17} /><div><h3>Change password</h3><p>Enter your current password and choose a new one.</p></div></div>
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success"><Check size={16} />{success}</div>}
        <form className="form-stack modal-form" onSubmit={submit}>
          <div className="field"><label htmlFor="profile-current-password">Current password</label><input className="plain-input" id="profile-current-password" type="password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required /></div>
          <div className="field"><label htmlFor="profile-new-password">New password</label><input className="plain-input" id="profile-new-password" type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} minLength={8} maxLength={16} pattern="(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,16}" required /><span className="field-hint">{passwordHint}</span></div>
          <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Close</button><button className="button button-primary" disabled={busy}><KeyRound size={16} />{busy ? 'Updating…' : 'Update password'}</button></div>
        </form>
      </section>
    </div>
  </Modal>;
}

function Modal({ title, subtitle, onClose, children }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><h2 id="modal-title">{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></div><div className="modal-body">{children}</div></section></div>;
}

function EmptyState({ icon: Icon, title, message }) {
  return <div className="empty-state"><div><Icon size={24} /></div><h3>{title}</h3><p>{message}</p></div>;
}

export default App;
