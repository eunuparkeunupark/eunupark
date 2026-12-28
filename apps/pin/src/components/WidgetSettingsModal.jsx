import { useEffect, useState } from 'react'
import { CLOCK_FONTS } from '../utils/bookmarkSerialization'
import { useLanguage } from '../i18n/LanguageContext'
import { LOCALES } from '../i18n/translations'
import Modal from './Modal'

function useLiveTime() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

// 공통 스위치: 켜짐은 앱 기본색(검정), 꺼짐은 옅은 회색
function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="pin-switch"
    >
      <span aria-hidden="true" />
    </button>
  )
}

// 공통 회색 스위치(.w-seg, Study Test/Words 와 같음)
function Segmented({ options, value, onChange }) {
  return (
    <div className="w-seg pin-seg">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function WidgetSettingsModal({ clockItem, searchItem, density, onChangeDensity, onUpdateClock, onUpdateSearch, onClose }) {
  const { t, language, setLanguage, localeTag } = useLanguage()
  const now = useLiveTime()
  const clockVisible = clockItem?.visible ?? true
  const selectedFont = CLOCK_FONTS.find((font) => font.id === (clockItem?.fontFamily ?? 'default')) ?? CLOCK_FONTS[0]

  const previewTime = now.toLocaleTimeString(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
    ...((clockItem?.showSeconds ?? true) ? { second: '2-digit' } : {}),
    hour12: Boolean(clockItem?.hour12),
  })

  return (
    <Modal title={t.widgetSettings} onClose={onClose}>
      <div className="pin-modal-body">
        <section className="pin-section">
          <span className="pin-label">{t.language}</span>
          <Segmented
            options={LOCALES.map((locale) => ({ id: locale.id, label: locale.label }))}
            value={language}
            onChange={setLanguage}
          />
        </section>

        <section className="pin-section">
          <span className="pin-label">{t.gridSize}</span>
          <Segmented
            options={[
              { id: 's', label: t.gridSmall },
              { id: 'm', label: t.gridMedium },
              { id: 'l', label: t.gridLarge },
            ]}
            value={density}
            onChange={onChangeDensity}
          />
        </section>

        {clockItem && (
          <section className="pin-section">
            <div className="pin-row">
              <span className="pin-row-title">{t.showClock}</span>
              <Toggle
                label={t.showClock}
                checked={clockVisible}
                onChange={(checked) => onUpdateClock({ visible: checked })}
              />
            </div>

            {clockVisible && (
              <>
                <div className="pin-clock-preview" style={{ fontFamily: selectedFont.fontFamily }}>
                  {previewTime}
                </div>

                <div className="pin-row-stack">
                  <span className="pin-label">{t.font}</span>
                  <div className="pin-font-list">
                    {CLOCK_FONTS.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        aria-pressed={font.id === selectedFont.id}
                        onClick={() => onUpdateClock({ fontFamily: font.id })}
                        style={{ fontFamily: font.fontFamily }}
                      >
                        {font.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pin-row-stack">
                  <span className="pin-label">{t.timeFormat}</span>
                  <Segmented
                    options={[
                      { id: '24', label: '24H' },
                      { id: '12', label: '12H (AM/PM)' },
                    ]}
                    value={clockItem.hour12 ? '12' : '24'}
                    onChange={(id) => onUpdateClock({ hour12: id === '12' })}
                  />
                </div>

                <div className="pin-row">
                  <span className="pin-row-sub">{t.showSeconds}</span>
                  <Toggle
                    label={t.showSeconds}
                    checked={clockItem.showSeconds ?? true}
                    onChange={(checked) => onUpdateClock({ showSeconds: checked })}
                  />
                </div>
                <div className="pin-row">
                  <span className="pin-row-sub">{t.showDate}</span>
                  <Toggle
                    label={t.showDate}
                    checked={clockItem.showDate ?? true}
                    onChange={(checked) => onUpdateClock({ showDate: checked })}
                  />
                </div>
              </>
            )}
          </section>
        )}

        {searchItem && (
          <section className="pin-section">
            <div className="pin-row">
              <span className="pin-row-title">{t.showSearch}</span>
              <Toggle
                label={t.showSearch}
                checked={searchItem.visible ?? true}
                onChange={(checked) => onUpdateSearch({ visible: checked })}
              />
            </div>
          </section>
        )}

        <button type="button" onClick={onClose} className="w-btn w-primary pin-modal-action">
          {t.done}
        </button>
      </div>
    </Modal>
  )
}

export default WidgetSettingsModal
