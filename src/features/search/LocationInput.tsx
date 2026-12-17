import { CircleDot, MapPin, Search, X } from 'lucide-react'
import type { Field } from './types'
import type { SearchController } from './useSearch'

export function LocationInput({field, search}: {field: Field; search: SearchController}) {
  const { text, place } = search.entries[field]
  const source = field === 'source'
  const Icon = source ? CircleDot : MapPin
  const items = search.panel?.field === field ? search.panel.items : undefined
  const open = !!items?.length
  const label = source ? 'Source' : 'Destination'
  return (
    <form className="location flex items-center" data-selected={!!place}
      onSubmit={event => { event.preventDefault(); search.submit(field) }}>
      <Icon size={18} className={source ? 'text-accent' : 'text-ink'} />
      <input id={'location-' + field} aria-label={label} placeholder={source ? 'Enter starting point' : 'Enter destination'}
        role="combobox" aria-expanded={open} aria-controls={open ? 'places' : undefined}
        aria-activedescendant={open ? 'place-' + search.highlight : undefined}
        autoComplete="off" enterKeyHint="search" maxLength={160}
        value={text} onChange={e => search.edit(field, e.target.value)}
        onFocus={e => {
          if (search.panel && search.panel.field !== field) search.dismiss()
          if (place) e.target.select()
        }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || !items?.length) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const delta = e.key === 'ArrowDown' ? 1 : -1
            search.setHighlight(i => (i + delta + items.length) % items.length)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            search.select(field, items[search.highlight])
          }
        }} />
      {text && <button type="button" aria-label={'Clear ' + field} onClick={event => {
        search.edit(field, '')
        event.currentTarget.form?.querySelector('input')?.focus()
      }}><X size={16} /></button>}
      {!place && <button aria-label={'Search ' + field} title={'Search ' + field}
        onClick={e => e.currentTarget.form?.querySelector('input')?.focus()}><Search size={17} /></button>}
    </form>
  )
}
