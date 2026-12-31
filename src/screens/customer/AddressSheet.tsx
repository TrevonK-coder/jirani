import { useCallback, useState } from 'react'
import { ESTATE_NAMES, estatePoint, nearEldoret, nearestEstate } from '../../geo'
import type { LatLng } from '../../geo'
import { useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { Sheet, useToast } from '../../ui/kit'
import { locateMe, PinPicker, usePlace } from '../../ui/Map'

/** Delivery address: drag the real map to the gate, pick the estate, add a landmark. */
export function AddressSheet({ open, onClose, title = 'Where should we deliver?', forOrder }: { open: boolean; onClose: () => void; title?: string; forOrder?: boolean }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open && <AddressForm onDone={onClose} forOrder={forOrder} />}
    </Sheet>
  )
}

/** `forOrder`: at checkout the rider needs a landmark, so it can't be left out or too short. */
function AddressForm({ onDone, forOrder }: { onDone: () => void; forOrder?: boolean }) {
  const store = useStore()
  const toast = useToast()
  const p = store.profile
  const [pin, setPin] = useState<LatLng>(p.pin ?? estatePoint(p.estate))
  const [estate, setEstate] = useState(p.estate)
  const [landmark, setLandmark] = useState(p.landmark)
  const [tried, setTried] = useState(false)
  const short = !!forOrder && landmark.trim().length < 5
  const [msg, setMsg] = useState('')
  const [finding, setFinding] = useState(false)
  const place = usePlace(pin)

  const onPin = useCallback((q: LatLng) => {
    setPin(q)
    setEstate(nearestEstate(q).name)
  }, [])

  const locate = () => {
    setFinding(true)
    setMsg('')
    locateMe()
      .then((q) => {
        if (nearEldoret(q)) {
          onPin(q)
          setMsg('Found you. Drag the map if the pin is not on your gate.')
        } else {
          setMsg("You're outside Eldoret. The pilot covers Eldoret estates for now, so drag the map to a spot there.")
        }
      })
      .catch(() => setMsg("Couldn't get your location. Drag the map to your gate instead."))
      .finally(() => setFinding(false))
  }

  return (
    <div className="form">
      <div className="picker-wrap">
        <PinPicker value={pin} onChange={onPin} />
        <button className="locate-btn" onClick={locate} disabled={finding} aria-label="Use my current location">
          <Icon name="navigation" size={18} /> {finding ? 'Finding you…' : 'My location'}
        </button>
      </div>
      <div className="place-line">
        <Icon name="pin" size={18} />
        <span className="grow">
          <b>{place || 'Finding the street…'}</b>
          <small>Drag the map so the pin sits on your gate</small>
        </span>
      </div>
      {msg && <small className="hint-text">{msg}</small>}

      <div className="field">
        <span>Estate</span>
        <div className="chips scroll">
          {ESTATE_NAMES.map((e) => (
            <button
              key={e}
              className={`chip ${estate === e ? 'on' : ''}`}
              onClick={() => {
                setEstate(e)
                setPin(estatePoint(e))
              }}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Landmark (what the rider looks for)</span>
        <textarea rows={2} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Blue gate next to AIC church, 3rd house on the left" maxLength={200} />
        {tried && short && <small className="error">Say a little more, so the rider finds you. Like "Blue gate next to the church"</small>}
      </label>
      <button
        className="btn btn-primary btn-block"
        onClick={() => {
          setTried(true)
          if (short) return
          store.saveProfile({ estate, landmark: landmark.trim(), pin, place: place || undefined })
          toast('Delivery address saved', 'pin')
          onDone()
        }}
      >
        Save address
      </button>
    </div>
  )
}
