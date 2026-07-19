import { AGE_BANDS } from '../data/ageBands'

function AgeBandSelector({ selectedAgeBand, onChange }) {
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
      {AGE_BANDS.map((band) => {
        const isSelected = band.code === selectedAgeBand
        return (
          <button
            key={band.code}
            type="button"
            onClick={() => onChange(band.code)}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-150
              ${isSelected ? 'bg-neutral-900 text-white' : 'bg-transparent text-neutral-500 ring-1 ring-neutral-200 hover:text-neutral-900'}`}
          >
            {band.label}
          </button>
        )
      })}
    </div>
  )
}

export default AgeBandSelector
