import { useEffect, useState } from 'react'
import { Settings2, X, Moon, Sun } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { cleanScheme } from '../config/palettes.js'

const ACCENTS = ['ember', 'rose', 'amber', 'sapphire']

export default function Configurator() {
  const [open, setOpen] = useState(false)
  const { theme, setTheme, accent, setAccent } = useApp()
  const { brand, settings } = useSettings()
  // When the admin enforces a colour scheme, people cannot pick their own accent (and not the mode if that is forced too)
  const scheme = cleanScheme(settings.colorScheme)
  const accentLocked = Boolean(scheme?.enforced)
  const modeLocked = Boolean(scheme?.enforced && scheme.forceMode)

  // The avatar menu (phones) opens this panel too.
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener('pulse:open-configurator', show)
    return () => window.removeEventListener('pulse:open-configurator', show)
  }, [])

  if (accentLocked && modeLocked) return null // nothing left for a person to change

  return (
    <>
      <button className="configurator-trigger" onClick={() => setOpen(true)} aria-label="Open settings">
        <Settings2 size={18} />
      </button>

      {open && <div className="configurator-backdrop" onClick={() => setOpen(false)} />}

      <div className={'configurator-panel' + (open ? ' open' : '')}>
        <div className="configurator-head">
          <div>
            <h2>Configurator</h2>
            <p>Personalize how {brand.name} looks for you.</p>
          </div>
          <button className="configurator-close" onClick={() => setOpen(false)}><X size={16} /></button>
        </div>
        <div className="configurator-body">
          {!modeLocked && <div className="configurator-section">
            <h3>Mode</h3>
            <div className="mode-toggle">
              <button
                className={'mode-btn' + (theme === 'dark' ? ' active' : '')}
                onClick={() => setTheme('dark')}
              >
                <Moon size={14} /> Dark
              </button>
              <button
                className={'mode-btn' + (theme === 'light' ? ' active' : '')}
                onClick={() => setTheme('light')}
              >
                <Sun size={14} /> Light
              </button>
            </div>
          </div>}
          {!accentLocked && <div className="configurator-section">
            <h3>Accent color</h3>
            <div className="accent-swatches">
              {ACCENTS.map((a) => (
                <button
                  key={a}
                  className={'accent-swatch swatch-' + a + (accent === a ? ' active' : '')}
                  onClick={() => setAccent(a)}
                  aria-label={a + ' accent'}
                />
              ))}
            </div>
          </div>}
          <div className="configurator-note">Preferences are saved to this browser.</div>
        </div>
      </div>
    </>
  )
}