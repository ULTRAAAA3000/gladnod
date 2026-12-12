import { framer, useIsAllowedTo } from "@framer/plugin"
import { useEffect, useState } from "react"
import { scriptUrl, tag, urlInHtml } from "./snippet.ts"
import "./App.css"

framer.showUI({ position: "top right", width: 280, height: 330 })

export function App() {
  const allowed = useIsAllowedTo("setCustomCode")
  const [current, setCurrent] = useState<string | null>(null)
  const [value, setValue] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => framer.subscribeToCustomCode((code) => setCurrent(urlInHtml(code.headStart.html))), [])

  const save = async () => {
    const url = scriptUrl(value)
    if (!url) {
      setError("That isn't a Gladnod snippet. Copy it from the Install section of your dashboard.")
      return
    }
    setError("")
    setBusy(true)
    try {
      await framer.setCustomCode({ html: tag(url), location: "headStart" })
      setValue("")
      framer.notify("Banner added. Publish your site to see it live.", { variant: "success" })
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await framer.setCustomCode({ html: null, location: "headStart" })
      framer.notify("Banner removed. Publish your site to apply.", { variant: "info" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <p className="lead">
        Show your <b>Gladnod</b> cookie banner on this site, with Google Consent Mode v2.
      </p>
      {current ? (
        <p className="status ok">Banner is on: {current.replace(/^https:\/\//, "")}</p>
      ) : (
        <p className="status">
          Paste the snippet from your{" "}
          <a href="https://gladnod.cc/signup" target="_blank" rel="noopener">
            free Gladnod account
          </a>{" "}
          (Install section).
        </p>
      )}
      <textarea
        aria-label="Gladnod snippet or site key"
        placeholder='<script src="https://gladnod.cc/s/abcd2345.js"></script>'
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={3}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="framer-button-primary" onClick={save} disabled={!allowed || busy || !value.trim()}>
        {current ? "Replace banner" : "Add banner"}
      </button>
      {current && (
        <button onClick={remove} disabled={!allowed || busy}>
          Remove banner
        </button>
      )}
      {!allowed && <p className="error">Only project owners and editors with permission can add site code.</p>}
      <p className="hint">
        <a href="https://gladnod.cc/docs/framer" target="_blank" rel="noopener">
          How to make other scripts wait for consent
        </a>
      </p>
    </main>
  )
}
