import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useSettings } from '../context/SettingsContext.jsx'
import { pageMeta } from '../config/pageTitles.js'

// Keeps the browser tab title and the <meta name="description"> in step with the page and the admin's settings
// (Business Settings -> Company info -> Page title / description). Renders nothing.
// Note: Google and chat apps (WhatsApp, Facebook) read the raw HTML without running this code, so for their
// previews the same text must also be in index.html on the server (see the deployment guide).
export default function PageMeta() {
  const { pathname } = useLocation()
  const { settings } = useSettings()
  const { title, description } = pageMeta(pathname, settings)

  useEffect(() => { document.title = title }, [title])
  useEffect(() => {
    let tag = document.querySelector('meta[name="description"]')
    if (!tag) { tag = document.createElement('meta'); tag.setAttribute('name', 'description'); document.head.appendChild(tag) }
    tag.setAttribute('content', description)
  }, [description])
  return null
}
