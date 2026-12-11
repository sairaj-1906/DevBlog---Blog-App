import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import api, { clearTokens, getAccess, getRefresh, saveTokens } from './api'
import './App.css'

const SessionContext = createContext(null)
const useSession = () => useContext(SessionContext)
const mediaUrl = (value) => value ? (value.startsWith('http') ? value : `${new URL(api.defaults.baseURL).origin}${value}`) : ''
const errorText = (error) => {
  const data = error.response?.data
  if (!data) return 'Could not reach the API. Make sure Django is running at the configured API address.'
  if (typeof data === 'string') return data
  return Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(' ') : typeof value === 'object' ? JSON.stringify(value) : value}`).join(' · ')
}

const SAFE_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'A', 'HR'])
function cleanNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const children = [...node.childNodes].map(cleanNode).join('')
  if (!SAFE_TAGS.has(node.tagName)) return children
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') || ''
    if (/^(https?:|mailto:)/i.test(href)) return `<a href="${href.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}" target="_blank" rel="noopener noreferrer">${children}</a>`
    return children
  }
  return `<${node.tagName.toLowerCase()}>${children}</${node.tagName.toLowerCase()}>`
}
function safeHtml(html = '') {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  return [...parsed.body.childNodes].map(cleanNode).join('')
}

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('devblog_theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState('')
  const refreshUser = async () => {
    if (!getAccess()) { setUser(null); setReady(true); return null }
    try {
      const { data } = await api.get('/accounts/profile/')
      setUser(data)
      return data
    } catch {
      setUser(null)
      return null
    } finally { setReady(true) }
  }
  useEffect(() => {
    queueMicrotask(refreshUser)
    const expired = () => { setUser(null); setNotice('Your session expired. Please sign in again.') }
    window.addEventListener('devblog:session-expired', expired)
    return () => window.removeEventListener('devblog:session-expired', expired)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('devblog_theme', theme)
  }, [theme])
  const session = useMemo(() => ({ user, setUser, refreshUser, setNotice, theme, setTheme }), [user, theme])
  if (!ready) return <div className="loading-screen"><span className="spinner-border text-primary" /> <span>Loading DevBlog…</span></div>
  return <BrowserRouter><SessionContext.Provider value={session}><Routes>
    <Route element={<SiteLayout notice={notice} setNotice={setNotice} />}>
      <Route index element={<FeedPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/posts/:slug" element={<PostPage />} />
      <Route path="/write" element={<RequireAuthor><PostEditor /></RequireAuthor>} />
      <Route path="/write/:slug" element={<RequireAuthor><PostEditor /></RequireAuthor>} />
      <Route path="/dashboard" element={<RequireAuthor><AuthorDashboard /></RequireAuthor>} />
      <Route path="/profile" element={<RequireLogin><ProfilePage /></RequireLogin>} />
      <Route path="/admin-dashboard" element={<RequireStaff><AdminDashboard /></RequireStaff>} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes></SessionContext.Provider></BrowserRouter>
}

function SiteLayout({ notice, setNotice }) {
  const { user, setUser, theme, setTheme } = useSession()
  const navigate = useNavigate()
  const signOut = async () => {
    try { if (getRefresh()) await api.post('/accounts/logout/', { refresh: getRefresh() }) } catch { /* tokens are cleared below */ }
    clearTokens(); setUser(null); setNotice('You have signed out.'); navigate('/')
  }
  return <div className="app-shell">
    <header className="site-header"><nav className="site-nav container">
      <Link className="brand" to="/"><span className="brand-mark"><i className="bi bi-journal-richtext" /></span> dev<span>blog</span></Link>
      <div className="nav-links"><Link to="/">Explore</Link>{(user?.role === 'author' || user?.is_staff) && <Link to="/dashboard">My writing</Link>}{user?.is_staff && <Link to="/admin-dashboard">Admin</Link>}</div>
      <div className="nav-actions"><button className="theme-toggle" type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} aria-pressed={theme === 'dark'} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}><i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} /><span>{theme === 'dark' ? 'Light' : 'Dark'}</span></button>{user ? <><Link className="write-link" to="/write"><i className="bi bi-plus-lg" /> Write</Link><Link className="user-chip" to="/profile">{user.avatar ? <img src={mediaUrl(user.avatar)} alt="" /> : <span>{user.username[0]?.toUpperCase()}</span>}<b>{user.username}</b></Link><button className="icon-btn" title="Sign out" onClick={signOut}><i className="bi bi-box-arrow-right" /></button></> : <><Link className="login-link" to="/login">Log in</Link><Link className="btn btn-primary btn-sm rounded-pill px-3" to="/register">Get started</Link></>}</div>
    </nav></header>
    <main className="container app-main">{notice && <div className="alert alert-info alert-dismissible mt-3">{notice}<button className="btn-close" onClick={() => setNotice('')} aria-label="Dismiss" /></div>}<Outlet /></main>
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-about"><Link className="brand footer-brand" to="/"><span className="brand-mark"><i className="bi bi-journal-richtext" /></span> dev<span>blog</span></Link><p>A place to share what you learn, build, and discover.</p></div>
          <div className="footer-links"><strong>Explore</strong><Link to="/">Latest stories</Link><Link to="/register">Join the community</Link></div>
          <div className="footer-links"><strong>Your space</strong>{user ? <><Link to="/profile">Profile settings</Link>{(user.role === 'author' || user.is_staff) && <><Link to="/dashboard">Writing dashboard</Link><Link to="/write">Write a story</Link></>}{user.is_staff && <Link to="/admin-dashboard">Admin overview</Link>}</> : <><Link to="/login">Sign in</Link><Link to="/register">Create an account</Link></>}</div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} DevBlog</span><span>Ideas, written clearly.</span></div>
      </div>
    </footer>
  </div>
}

function RequireLogin({ children }) {
  const { user } = useSession(); const location = useLocation()
  return user ? children : <Navigate to="/login" state={{ from: location.pathname }} replace />
}
function RequireAuthor({ children }) {
  const { user } = useSession()
  if (!user) return <Navigate to="/login" replace />
  return user.role === 'author' || user.is_staff ? children : <section className="empty-state"><i className="bi bi-pencil-square" /><h2>Author access required</h2><p>Your account is a reader account. Ask an administrator to grant author access.</p><Link className="btn btn-primary" to="/">Back to stories</Link></section>
}
function RequireStaff({ children }) {
  const { user } = useSession()
  return !user ? <Navigate to="/login" replace /> : user.is_staff ? children : <Navigate to="/" replace />
}

function AuthPage({ mode }) {
  const { setUser, setNotice } = useSession(); const navigate = useNavigate(); const location = useLocation()
  const [values, setValues] = useState({ username: '', email: '', password: '', password_confirm: '' }); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const register = mode === 'register'
  const change = (event) => setValues({ ...values, [event.target.name]: event.target.value })
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (register) {
        await api.post('/accounts/register/', values)
        setNotice('Your reader account is ready. Sign in to continue.')
        navigate('/login')
      } else {
        const { data } = await api.post('/accounts/login/', { username: values.username, password: values.password })
        saveTokens(data.access, data.refresh)
        const { data: profile } = await api.get('/accounts/profile/')
        setUser(profile); setNotice('Welcome back.'); navigate(location.state?.from || '/')
      }
    } catch (requestError) { setError(errorText(requestError)) } finally { setBusy(false) }
  }
  return <div className="auth-wrap"><section className="auth-aside"><span className="eyebrow">A home for curious minds</span><h1>Write what<br />you know.</h1><p>Thoughtful stories from people who build, learn, and share.</p><div className="aside-stats"><div><strong>01</strong><span>Find your voice</span></div><div><strong>02</strong><span>Share your craft</span></div><div><strong>03</strong><span>Grow together</span></div></div></section>
    <section className="auth-panel"><div className="auth-panel-top"><span className="eyebrow">{register ? 'Create your account' : 'Good to see you'}</span><h2>{register ? 'Join the community' : 'Welcome back'}</h2><p>{register ? 'Start with a free reader account.' : 'Sign in to pick up where you left off.'}</p></div>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit} className="form-stack"><Field label="Username" name="username" value={values.username} onChange={change} autoComplete="username" required />{register && <Field label="Email address" name="email" type="email" value={values.email} onChange={change} autoComplete="email" required />}<Field label="Password" name="password" type="password" value={values.password} onChange={change} autoComplete={register ? 'new-password' : 'current-password'} required />{register && <Field label="Confirm password" name="password_confirm" type="password" value={values.password_confirm} onChange={change} autoComplete="new-password" required />}<button className="btn btn-primary btn-lg rounded-pill mt-2" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <i className="bi bi-arrow-right ms-2" /></button></form>
      <p className="auth-switch">{register ? 'Already have an account?' : 'New to DevBlog?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
    </section></div>
}

function Field({ label, ...props }) { return <label className="field"><span>{label}</span><input className="form-control" {...props} /></label> }

function FeedPage() {
  const { user } = useSession(); const [items, setItems] = useState([]); const [categories, setCategories] = useState([]); const [query, setQuery] = useState(''); const [category, setCategory] = useState(''); const [order, setOrder] = useState('-published_at'); const [page, setPage] = useState(1); const [pages, setPages] = useState(1); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  useEffect(() => { api.get('/categories/').then(({ data }) => setCategories(data.results || data)).catch(() => {}) }, [])
  useEffect(() => { let alive = true; const timer = window.setTimeout(() => { setLoading(true); const params = { page, page_size: 9, ordering: order }; if (query.trim()) params.search = query.trim(); if (category) params.category = category
    api.get('/posts/', { params }).then(({ data }) => { if (alive) { setItems(data.results || data); setPages(data.count ? Math.max(1, Math.ceil(data.count / 9)) : 1); setError('') } }).catch((e) => alive && setError(errorText(e))).finally(() => alive && setLoading(false))
  }, 0); return () => { alive = false; window.clearTimeout(timer) }
  }, [query, category, order, page, user?.id])
  return <>
    <section className="hero-banner"><div className="hero-content"><span className="eyebrow">Ideas worth sharing</span><h1>Make space for<br /><em>better thinking.</em></h1><p>Discover practical notes, deep dives, and fresh perspectives from the developer community.</p>{(user?.role === 'author' || user?.is_staff) && <Link to="/write" className="btn btn-light rounded-pill px-4">Write a story <i className="bi bi-arrow-up-right ms-2" /></Link>}</div><div className="hero-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="hero-note note-one"><i className="bi bi-braces" /><span>Build</span></div><div className="hero-note note-two"><i className="bi bi-lightbulb" /><span>Explore</span></div><div className="hero-note note-three"><i className="bi bi-pencil" /><span>Share</span></div><div className="hero-core"><i className="bi bi-journal-code" /></div></div></section>
    <div className="feed-heading"><div><span className="eyebrow">THE LATEST</span><h2>Stories from the community</h2></div><div className="feed-controls"><div className="search-box"><i className="bi bi-search" /><input aria-label="Search posts" placeholder="Search stories…" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }} /></div><select className="form-select" aria-label="Filter by category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }}><option value="">All categories</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select className="form-select sort-select" aria-label="Sort stories" value={order} onChange={(e) => setOrder(e.target.value)}><option value="-published_at">Newest</option><option value="published_at">Oldest</option><option value="title">Title A–Z</option></select></div></div>
    {error && <div className="alert alert-danger">{error}</div>}
    {loading ? <Loading /> : items.length ? <div className="story-grid">{items.map((post, index) => <PostCard key={post.id} post={post} index={index} />)}</div> : <div className="empty-state"><i className="bi bi-journal-x" /><h3>No stories found</h3><p>Try a different search or category.</p></div>}
    {pages > 1 && <Pagination page={page} pages={pages} onChange={setPage} />}
  </>
}

function PostCard({ post, index = 0, onDelete }) {
  const { user, setNotice } = useSession(); const [liked, setLiked] = useState(post.liked_by_user); const [likes, setLikes] = useState(post.likes_count || 0); const [busy, setBusy] = useState(false)
  const toggleLike = async () => { if (!user) return; setBusy(true); try { const { data } = await api.post(`/likes/posts/${post.id}/toggle/`); setLiked(data.liked); setLikes(data.likes_count) } catch { setNotice('Could not update the like. Please try again.') } finally { setBusy(false) } }
  const canManage = user && (user.is_staff || user.id === post.author)
  return <article className={`story-card story-card-${index % 3}`}>
    <Link className="card-image" to={`/posts/${post.slug}`}>{post.cover_image ? <img src={mediaUrl(post.cover_image)} alt="" /> : <div className={`cover-placeholder cover-${index % 5}`}><span>{post.category_name || 'DevBlog'}</span><i className="bi bi-braces-asterisk" /></div>}</Link>
    <div className="story-body"><div className="story-meta"><span>{post.category_name || 'Community'}</span><span>{new Date(post.published_at || post.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span></div>
      <Link className="story-title" to={`/posts/${post.slug}`}><h3>{post.title}</h3></Link><p className="story-excerpt">{post.excerpt || safeHtml(post.content).replace(/<[^>]*>/g, ' ').slice(0, 155)}</p>
      <div className="story-footer"><Link className="author-name" to={`/posts/${post.slug}`}><span className="author-dot">{post.author_username?.[0]?.toUpperCase()}</span>{post.author_username}</Link><div className="card-actions"><button className={`like-button ${liked ? 'liked' : ''}`} onClick={toggleLike} disabled={!user || busy} title={user ? 'Like story' : 'Sign in to like'}><i className={`bi ${liked ? 'bi-heart-fill' : 'bi-heart'}`} /> {likes}</button>{canManage && <><Link className="small-action" to={`/write/${post.slug}`} title="Edit"><i className="bi bi-pencil" /></Link>{onDelete && <button className="small-action text-danger" onClick={() => onDelete(post)} title="Delete"><i className="bi bi-trash" /></button>}</>}</div></div>
    </div>
  </article>
}

function PostPage() {
  const { slug } = useParams(); const { user } = useSession(); const [post, setPost] = useState(null); const [comments, setComments] = useState([]); const [text, setText] = useState(''); const [replyTo, setReplyTo] = useState(null); const [error, setError] = useState('')
  const load = useCallback(async () => { try { const { data: detail } = await api.get(`/posts/${slug}/`); setPost(detail); const response = await api.get('/comments/', { params: { post: detail.id, page_size: 100 } }); setComments(response.data.results || response.data) } catch (e) { setError(errorText(e)) } }, [slug])
  useEffect(() => { queueMicrotask(load) }, [load])
  const addComment = async (event) => { event.preventDefault(); try { await api.post('/comments/', { post: post.id, content: text, parent: replyTo }); setText(''); setReplyTo(null); await load() } catch (e) { setError(errorText(e)) } }
  const removeComment = async (comment) => { if (!window.confirm('Delete this comment?')) return; await api.delete(`/comments/${comment.id}/`); setComments(comments.filter((item) => item.id !== comment.id && item.parent !== comment.id)) }
  if (error && !post) return <div className="empty-state"><i className="bi bi-exclamation-circle" /><h2>Story unavailable</h2><p>{error}</p><Link to="/">Back to stories</Link></div>
  if (!post) return <Loading />
  const owner = user && (user.is_staff || user.id === post.author)
  const topLevel = comments.filter((comment) => !comment.parent)
  return <article className="article-layout"><div className="article-main"><Link to="/" className="back-link"><i className="bi bi-arrow-left" /> All stories</Link><div className="article-kicker">{post.category_name}</div><h1 className="article-title">{post.title}</h1>{post.excerpt && <p className="article-deck">{post.excerpt}</p>}<div className="article-byline"><span className="author-dot">{post.author_username?.[0]?.toUpperCase()}</span><div><strong>{post.author_username}</strong><span>{new Date(post.published_at || post.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span></div>{owner && <Link className="btn btn-outline-primary btn-sm ms-auto" to={`/write/${post.slug}`}><i className="bi bi-pencil me-1" /> Edit story</Link>}</div>
    {post.cover_image && <img className="article-cover" src={mediaUrl(post.cover_image)} alt="" />}
    <div className="article-content" dangerouslySetInnerHTML={{ __html: safeHtml(post.content) }} />
    {post.tag_names?.length > 0 && <div className="tag-list">{post.tag_names.map((tag) => <span className="tag-pill" key={tag}>#{tag}</span>)}</div>}
    <div className="article-endline"><span /> Thanks for reading <span /></div>
    <section className="comments-section"><div className="comments-head"><div><span className="eyebrow">JOIN THE CONVERSATION</span><h2>Responses <span>{comments.length}</span></h2></div></div>
      {user ? <form className="comment-form" onSubmit={addComment}><div className="comment-avatar">{user.username[0]?.toUpperCase()}</div><div className="comment-input-wrap">{replyTo && <div className="replying">Replying to a comment <button type="button" onClick={() => setReplyTo(null)}>Cancel</button></div>}<textarea className="form-control" rows="3" maxLength="2000" placeholder="Add a thoughtful response…" value={text} onChange={(e) => setText(e.target.value)} required /><button className="btn btn-primary rounded-pill mt-2" disabled={!text.trim()}>Post response</button></div></form> : <p className="signin-hint"><Link to="/login">Sign in</Link> to join the conversation.</p>}
      <div className="comment-list">{topLevel.map((comment) => <CommentItem key={comment.id} comment={comment} replies={comments.filter((item) => item.parent === comment.id)} user={user} onReply={setReplyTo} onDelete={removeComment} />)}{!comments.length && <p className="text-secondary py-4">No responses yet. Start the conversation.</p>}</div>
    </section></div><aside className="article-rail"><div className="rail-card"><span className="eyebrow">ABOUT THE AUTHOR</span><div className="rail-author"><span className="author-dot large">{post.author_username?.[0]?.toUpperCase()}</span><strong>{post.author_username}</strong></div><p>Sharing notes, lessons, and ideas with the DevBlog community.</p></div><div className="rail-card"><span className="eyebrow">STORY DETAILS</span><div className="rail-stat"><span><i className="bi bi-heart" /> Appreciation</span><strong>{post.likes_count || 0}</strong></div><div className="rail-stat"><span><i className="bi bi-chat-left-text" /> Responses</span><strong>{comments.length}</strong></div>{post.category_name && <div className="rail-stat"><span><i className="bi bi-bookmark" /> Filed under</span><strong>{post.category_name}</strong></div>}</div></aside></article>
}

function CommentItem({ comment, replies, user, onReply, onDelete }) {
  const [editing, setEditing] = useState(false); const [value, setValue] = useState(comment.content); const [savedValue, setSavedValue] = useState(comment.content)
  const mine = user && (user.is_staff || user.id === comment.author)
  const save = async (event) => { event.preventDefault(); await api.patch(`/comments/${comment.id}/`, { content: value }); setSavedValue(value); setEditing(false) }
  return <div className="comment-item"><div className="comment-avatar">{comment.author_username?.[0]?.toUpperCase()}</div><div className="comment-content"><div className="comment-byline"><strong>{comment.author_username}</strong><time>{new Date(comment.created_at).toLocaleDateString()}</time></div>{editing ? <form onSubmit={save}><textarea className="form-control" value={value} onChange={(e) => setValue(e.target.value)} /><button className="btn btn-sm btn-primary mt-2">Save</button><button type="button" className="btn btn-sm btn-link" onClick={() => setEditing(false)}>Cancel</button></form> : <p>{savedValue}</p>}<div className="comment-actions"><button onClick={() => onReply(comment.id)}><i className="bi bi-reply" /> Reply</button>{mine && <><button onClick={() => setEditing(true)}>Edit</button><button className="text-danger" onClick={() => onDelete(comment)}>Delete</button></>}</div>{replies.map((reply) => <div className="reply-item" key={reply.id}><div className="comment-avatar small-avatar">{reply.author_username?.[0]?.toUpperCase()}</div><div><div className="comment-byline"><strong>{reply.author_username}</strong><time>{new Date(reply.created_at).toLocaleDateString()}</time></div><p>{reply.content}</p>{user && (user.is_staff || user.id === reply.author) && <button className="comment-actions" onClick={() => onDelete(reply)}>Delete</button>}</div></div>)}</div></div>
}

function PostEditor() {
  const { slug } = useParams(); const navigate = useNavigate(); const { setNotice } = useSession(); const editorRef = useRef(null); const initialized = useRef(false)
  const [categories, setCategories] = useState([]); const [tags, setTags] = useState([]); const [form, setForm] = useState({ title: '', excerpt: '', category: '', status: 'draft', tags: [] }); const [cover, setCover] = useState(null); const [existingCover, setExistingCover] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  useEffect(() => { Promise.all([api.get('/categories/'), api.get('/tags/')]).then(([cats, tagList]) => { setCategories(cats.data.results || cats.data); setTags(tagList.data.results || tagList.data) }).catch((e) => setError(errorText(e))) }, [])
  useEffect(() => { if (!slug || initialized.current) return; initialized.current = true; api.get(`/posts/${slug}/`).then(({ data }) => { setForm({ title: data.title, excerpt: data.excerpt || '', category: data.category, status: data.status, tags: data.tags || [] }); setExistingCover(data.cover_image || ''); if (editorRef.current) editorRef.current.innerHTML = safeHtml(data.content) }).catch((e) => setError(errorText(e))) }, [slug])
  const toolbar = (command, value = null) => { editorRef.current?.focus(); document.execCommand(command, false, value) }
  const submit = async (event) => { event.preventDefault(); setBusy(true); setError(''); const body = new FormData(); Object.entries(form).forEach(([key, value]) => { if (key !== 'tags') body.append(key, value) }); form.tags.forEach((id) => body.append('tags', id)); body.append('content', safeHtml(editorRef.current?.innerHTML || '')); if (cover) body.append('cover_image', cover)
    try { const { data } = slug ? await api.patch(`/posts/${slug}/`, body) : await api.post('/posts/', body); setNotice(data.status === 'published' ? 'Your story is published.' : 'Draft saved.'); navigate(`/posts/${data.slug}`) } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <section className="editor-page"><div className="editor-heading"><div><span className="eyebrow">YOUR STORY, YOUR SPACE</span><h1>{slug ? 'Edit story' : 'Write a story'}</h1></div><Link to="/dashboard" className="back-link">Back to dashboard</Link></div>{error && <div className="alert alert-danger">{error}</div>}
    <form onSubmit={submit} className="editor-layout"><div className="editor-main"><input className="title-input" aria-label="Story title" placeholder="Give your story a title…" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength="200" /><textarea className="excerpt-input" aria-label="Story summary" placeholder="Add a short summary for the story card…" value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} maxLength="300" rows="2" />
      <div className="rich-toolbar"><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => toolbar('bold')} title="Bold"><b>B</b></button><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => toolbar('italic')} title="Italic"><i>I</i></button><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => toolbar('formatBlock', 'h2')} title="Heading">H2</button><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => toolbar('insertUnorderedList')} title="Bulleted list"><i className="bi bi-list-ul" /></button><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { const url = window.prompt('Link URL'); if (url) toolbar('createLink', url) }} title="Insert link"><i className="bi bi-link-45deg" /></button><span>Rich text</span></div>
      <div className="rich-editor" contentEditable suppressContentEditableWarning data-placeholder="Tell your story…" ref={editorRef} />
    </div><aside className="editor-sidebar"><div className="editor-side-card"><h3>Publish settings</h3><label className="field"><span>Category</span><select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required><option value="">Choose category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="field"><span>Tags</span><select className="form-select" multiple value={form.tags.map(String)} onChange={(e) => setForm({ ...form, tags: [...e.target.selectedOptions].map((option) => Number(option.value)) })}>{tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select><small>Use Ctrl or Cmd to select more than one.</small></label><label className="field"><span>Cover image</span><input className="form-control" type="file" accept="image/*" onChange={(e) => setCover(e.target.files[0])} />{existingCover && !cover && <img className="cover-preview" src={mediaUrl(existingCover)} alt="Current cover" />}</label><label className="field"><span>Visibility</span><select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option></select></label><button className="btn btn-primary rounded-pill w-100" disabled={busy}>{busy ? 'Saving…' : form.status === 'published' ? 'Publish story' : 'Save draft'}</button></div><p className="editor-tip"><i className="bi bi-info-circle" /> Your story is private while it is a draft.</p></aside></form>
  </section>
}

function AuthorDashboard() {
  const { user, setNotice } = useSession(); const [stats, setStats] = useState(null); const [posts, setPosts] = useState([]); const [filter, setFilter] = useState('all'); const [error, setError] = useState('')
  const load = useCallback(async () => { try { const [summary, postList] = await Promise.all([api.get('/accounts/dashboard/author/'), api.get('/posts/', { params: { author: user.id, page_size: 100, ordering: '-updated_at', ...(filter !== 'all' ? { status: filter } : {}) } })]); setStats(summary.data); setPosts(postList.data.results || postList.data) } catch (e) { setError(errorText(e)) } }, [filter, user.id])
  useEffect(() => { queueMicrotask(load) }, [load])
  const deletePost = async (post) => { if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return; try { await api.delete(`/posts/${post.slug}/`); setNotice('Story deleted.'); load() } catch (e) { setError(errorText(e)) } }
  return <section className="dashboard-page"><div className="page-heading"><div><span className="eyebrow">WRITER SPACE</span><h1>Your dashboard</h1><p>Keep track of your stories and how readers respond.</p></div><Link to="/write" className="btn btn-primary rounded-pill"><i className="bi bi-plus-lg me-2" />New story</Link></div>{error && <div className="alert alert-danger">{error}</div>}
    <div className="metric-grid">{[['Stories', stats?.total, 'bi-journal-text'], ['Published', stats?.published, 'bi-send'], ['Drafts', stats?.drafts, 'bi-file-earmark'], ['Responses', stats?.comments, 'bi-chat-left-text'], ['Likes', stats?.likes, 'bi-heart']].map(([label, value, icon]) => <div className="metric-card" key={label}><span className="metric-icon"><i className={`bi ${icon}`} /></span><div><strong>{value ?? '—'}</strong><span>{label}</span></div></div>)}</div>
    <div className="dashboard-list-head"><div><span className="eyebrow">YOUR WRITING</span><h2>Stories</h2></div><select className="form-select status-select" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All stories</option><option value="published">Published</option><option value="draft">Drafts</option></select></div>
    {posts.length ? <div className="dashboard-post-list">{posts.map((post) => <div className="dashboard-post" key={post.id}><div className="post-status-dot"><i className={`bi ${post.status === 'published' ? 'bi-globe2' : 'bi-file-earmark'}`} /></div><div className="dashboard-post-info"><Link to={`/posts/${post.slug}`}>{post.title}</Link><span>{post.category_name} · Updated {new Date(post.updated_at).toLocaleDateString()}</span></div><span className={`status-pill ${post.status}`}>{post.status}</span><span className="post-likes"><i className="bi bi-heart" /> {post.likes_count || 0}</span><Link className="small-action" to={`/write/${post.slug}`} title="Edit"><i className="bi bi-pencil" /></Link><button className="small-action text-danger" title="Delete" onClick={() => deletePost(post)}><i className="bi bi-trash" /></button></div>)}</div> : <div className="empty-state"><i className="bi bi-journal-plus" /><h3>No stories here yet</h3><p>Start a draft or publish your first story.</p><Link to="/write" className="btn btn-primary rounded-pill">Write a story</Link></div>}
  </section>
}

function ProfilePage() {
  const { user, refreshUser, setNotice } = useSession(); const [form, setForm] = useState({ username: user.username, email: user.email, bio: user.bio || '', website: user.website || '' }); const [avatar, setAvatar] = useState(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const save = async (event) => { event.preventDefault(); setBusy(true); setError(''); const data = new FormData(); Object.entries(form).forEach(([key, value]) => data.append(key, value)); if (avatar) data.append('avatar', avatar); try { await api.patch('/accounts/profile/', data); await refreshUser(); setNotice('Your profile was updated.') } catch (e) { setError(errorText(e)) } finally { setBusy(false) } }
  return <section className="profile-page"><div className="page-heading"><div><span className="eyebrow">YOUR ACCOUNT</span><h1>Profile settings</h1><p>Keep your public profile up to date.</p></div></div><div className="profile-card"><div className="profile-card-top"><div className="profile-avatar">{user.avatar ? <img src={mediaUrl(user.avatar)} alt="Profile" /> : user.username[0]?.toUpperCase()}</div><div><h2>{user.username}</h2><span className="status-pill published text-capitalize">{user.role}</span></div></div>{error && <div className="alert alert-danger">{error}</div>}<form onSubmit={save} className="profile-form"><div className="profile-fields"><Field label="Username" name="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /><Field label="Email address" name="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /><Field label="Website" name="website" type="url" placeholder="https://example.com" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /><label className="field"><span>Profile photo</span><input className="form-control" type="file" accept="image/*" onChange={(e) => setAvatar(e.target.files[0])} /></label><label className="field field-wide"><span>Bio</span><textarea className="form-control" rows="4" maxLength="500" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="A little about you…" /></label></div><button className="btn btn-primary rounded-pill px-4" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></form></div></section>
}

function AdminDashboard() {
  const [stats, setStats] = useState(null); const [error, setError] = useState('')
  useEffect(() => { api.get('/accounts/dashboard/admin/').then(({ data }) => setStats(data)).catch((e) => setError(errorText(e))) }, [])
  return <section className="dashboard-page"><div className="page-heading"><div><span className="eyebrow">SITE MANAGEMENT</span><h1>Admin overview</h1><p>Current activity across the DevBlog community.</p></div><a className="btn btn-outline-primary rounded-pill" href={`${new URL(api.defaults.baseURL).origin}/admin/`} target="_blank" rel="noreferrer"><i className="bi bi-gear me-2" />Django admin</a></div>{error && <div className="alert alert-danger">{error}</div>}<div className="metric-grid admin-metrics">{[['Members', stats?.users, 'bi-people'], ['Authors', stats?.authors, 'bi-person-workspace'], ['All stories', stats?.posts, 'bi-journal-richtext'], ['Published', stats?.published, 'bi-send'], ['Drafts', stats?.drafts, 'bi-file-earmark'], ['Comments', stats?.comments, 'bi-chat-left-text'], ['Likes', stats?.likes, 'bi-heart']].map(([label, value, icon]) => <div className="metric-card" key={label}><span className="metric-icon"><i className={`bi ${icon}`} /></span><div><strong>{value ?? '—'}</strong><span>{label}</span></div></div>)}</div><div className="admin-note"><i className="bi bi-shield-lock" /><div><strong>Administration tools</strong><p>Manage users, categories, tags, and content in Django admin. Grant author roles from a user’s account record.</p></div></div></section>
}

function Pagination({ page, pages, onChange }) { return <nav className="pagination-row" aria-label="Story pages"><button className="page-button" disabled={page <= 1} onClick={() => onChange(page - 1)}><i className="bi bi-arrow-left" /> Previous</button><span>Page <strong>{page}</strong> of {pages}</span><button className="page-button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next <i className="bi bi-arrow-right" /></button></nav> }
function Loading() { return <div className="loading-block"><span className="spinner-border text-primary" /><span>Loading…</span></div> }
function NotFound() { return <div className="empty-state"><i className="bi bi-compass" /><h2>We couldn’t find that page</h2><Link to="/">Return to stories</Link></div> }

export default App
