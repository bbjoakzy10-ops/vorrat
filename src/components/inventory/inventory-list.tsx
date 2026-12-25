'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import CategorySelect from '@/components/inventory/category-select'
import DateWheelPicker from '@/components/ui/date-wheel-picker'
import { deleteCategoryIfUnused } from '@/lib/categories'
import {
  Package, X, Trash2, Save, Pencil,
  Search, SlidersHorizontal, CalendarClock, ChevronRight
} from 'lucide-react'

type Product = {
  id: string
  name: string
  brand: string | null
  barcode: string | null
  category: string | null
  category_id: string | null
  package_size: string | null
  image_url: string | null
}

type Batch = {
  id: string
  product_id: string
  location_id: string
  quantity: number
  quantity_unit: string
  expiry_type: string
  expires_on: string | null
  opened_at: string | null
  opened_consume_by: string | null
  product: Product
}

type Location = {
  id: string
  name: string
}

type Category = {
  id: string
  name: string
}

const EXPIRY_FILTERS = [
  { value: 'all', label: 'Alle Ablaufdaten' },
  { value: 'overdue', label: 'Überfällig' },
  { value: 'today', label: 'Heute' },
  { value: 'tomorrow', label: 'Morgen' },
  { value: 'day-2-7', label: 'In 2–7 Tagen' },
  { value: 'later', label: 'Alles in Ordnung' },
  { value: 'none', label: 'Kein Ablaufdatum' },
] as const

type ExpiryFilter = (typeof EXPIRY_FILTERS)[number]['value']

function localDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getRelevantExpiryDate(batch: Batch) {
  return [batch.expires_on, batch.opened_consume_by]
    .filter((date): date is string => Boolean(date))
    .sort()[0] || null
}

function getDaysUntilDate(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const [todayYear, todayMonth, todayDay] = localDate().split('-').map(Number)
  const targetUtc = Date.UTC(year, month - 1, day)
  const todayUtc = Date.UTC(todayYear, todayMonth - 1, todayDay)
  return Math.round((targetUtc - todayUtc) / 86400000)
}

function matchesExpiryFilter(batch: Batch, filter: ExpiryFilter) {
  if (filter === 'all') return true

  const relevantDate = getRelevantExpiryDate(batch)
  if (!relevantDate) return filter === 'none'
  if (filter === 'none') return false

  const daysUntil = getDaysUntilDate(relevantDate)

  if (filter === 'overdue') return daysUntil < 0
  if (filter === 'today') return daysUntil === 0
  if (filter === 'tomorrow') return daysUntil === 1
  if (filter === 'day-2-7') return daysUntil >= 2 && daysUntil <= 7
  if (filter === 'later') return daysUntil >= 8

  return false
}

function getExpiryStatus(batch: Batch) {
  const expiry = getRelevantExpiryDate(batch)

  if (!expiry) {
    return { label: 'Kein Ablaufdatum', color: 'text-gray-500' }
  }

  const diff = getDaysUntilDate(expiry)

  if (diff < 0) return { label: 'Überfällig', color: 'text-red-700' }
  if (diff === 0) return { label: 'Heute', color: 'text-red-700' }
  if (diff === 1) return { label: 'Morgen', color: 'text-orange-700' }
  if (diff <= 3) return { label: `In ${diff} Tagen`, color: 'text-orange-700' }
  if (diff <= 7) return { label: `In ${diff} Tagen`, color: 'text-amber-700' }

  return { label: 'Alles in Ordnung', color: 'text-green-700' }
}

export default function InventoryList({
  initialItems,
  householdId,
  locations,
  categories,
}: {
  initialItems: Batch[]
  householdId: string
  locations: Location[]
  categories: Category[]
}) {
  const supabase = createClient()
  const router = useRouter()

  const [selected, setSelected] = useState<Batch | null>(null)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [categoryRevision, setCategoryRevision] = useState(0)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>('all')
  const [showFilters, setShowFilters] = useState(false)

  const [form, setForm] = useState({
    name: '',
    brand: '',
    barcode: '',
    category: '',
    packageSize: '',
    locationId: '',
    quantity: '1',
    unit: 'Stück',
    expiryType: 'best_before',
    expiresOn: '',
    openedAt: '',
    openedConsumeBy: '',
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const selectedCategory = categories.find(
    category => category.id === categoryFilter
  )

  const filteredItems = useMemo(() => {
    return initialItems.filter(item => {
      const term = search.trim().toLowerCase()

      const matchesSearch = !term || [
        item.product.name,
        item.product.brand,
        item.product.barcode,
        item.product.category,
      ].some(value => value?.toLowerCase().includes(term))

      const matchesCategory =
        !categoryFilter ||
        item.product.category_id === categoryFilter ||
        (
          Boolean(selectedCategory) &&
          !item.product.category_id &&
          item.product.category?.trim().toLocaleLowerCase('de') ===
            selectedCategory?.name.trim().toLocaleLowerCase('de')
        )

      const matchesLocation =
        !locationFilter || item.location_id === locationFilter

      const matchesExpiry = matchesExpiryFilter(item, expiryFilter)

      return matchesSearch && matchesCategory &&
        matchesLocation && matchesExpiry
    })
  }, [initialItems, search, categoryFilter, locationFilter, expiryFilter, selectedCategory])

  // When the combined 2–7 day filter is active, keep each day in its own
  // section and always show the soonest dates first.
  const groupedItems = useMemo(() => {
    if (expiryFilter !== 'day-2-7') {
      return [{ label: null as string | null, items: filteredItems }]
    }

    return Array.from({ length: 6 }, (_, index) => {
      const days = index + 2
      const items = filteredItems
        .filter(item => {
          const date = getRelevantExpiryDate(item)
          return date !== null && getDaysUntilDate(date) === days
        })
        .sort((a, b) => {
          const dateA = getRelevantExpiryDate(a) || ''
          const dateB = getRelevantExpiryDate(b) || ''
          return dateA.localeCompare(dateB) || a.product.name.localeCompare(b.product.name, 'de')
        })

      return { label: `In ${days} Tagen`, items }
    }).filter(group => group.items.length > 0)
  }, [expiryFilter, filteredItems])

  function openProduct(item: Batch) {
    setSelected(item)

    setForm({
      name: item.product.name || '',
      brand: item.product.brand || '',
      barcode: item.product.barcode || '',
      category: item.product.category || '',
      packageSize: item.product.package_size || '',
      locationId: item.location_id,
      quantity: String(item.quantity),
      unit: item.quantity_unit,
      expiryType: item.expiry_type,
      expiresOn: item.expires_on || '',
      openedAt: item.opened_at || '',
      openedConsumeBy: item.opened_consume_by || '',
    })

    setCategoryId(item.product.category_id || null)
    setCategoryRevision(value => value + 1)
    setError('')
    setConfirmDelete(false)
  }

  function closeModal() {
    setSelected(null)
    setError('')
    setConfirmDelete(false)
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault()

    if (!selected) return

    const name = form.name.trim()
    const amount = Number(form.quantity)

    if (!name || !Number.isFinite(amount) || amount <= 0) {
      setError('Bitte Produktname und Menge überprüfen.')
      return
    }

    if (form.category.trim() && !categoryId) {
      setError('Bitte eine Kategorie auswählen oder erstellen.')
      return
    }

    if (form.expiryType !== 'none' && !form.expiresOn) {
      setError('Bitte Ablaufdatum angeben.')
      return
    }

    if (form.openedConsumeBy && !form.openedAt) {
      setError('Bitte Öffnungsdatum angeben.')
      return
    }

    if (form.openedConsumeBy && form.openedConsumeBy < form.openedAt) {
      setError('Das Verbrauchsdatum liegt vor dem Öffnungsdatum.')
      return
    }

    setLoading(true)
    setError('')

    try {
      const previousCategoryId = selected.product.category_id

      const { error: productError } = await supabase
        .from('products')
        .update({
          name,
          brand: form.brand.trim() || null,
          barcode: form.barcode.trim() || null,
          category: form.category.trim() || null,
          category_id: categoryId,
          package_size: form.packageSize.trim() || null,
        })
        .eq('id', selected.product_id)
        .eq('household_id', householdId)

      if (productError) throw productError

      const { error: batchError } = await supabase
        .from('stock_batches')
        .update({
          location_id: form.locationId,
          quantity: amount,
          quantity_unit: form.unit,
          expiry_type: form.expiryType,
          expires_on: form.expiryType === 'none' ? null : form.expiresOn,
          opened_at: form.openedAt || null,
          opened_consume_by: form.openedConsumeBy || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selected.id)
        .eq('household_id', householdId)

      if (batchError) throw batchError

      if (previousCategoryId && previousCategoryId !== categoryId) {
        await deleteCategoryIfUnused(
          supabase,
          householdId,
          previousCategoryId
        )
      }

      closeModal()
      router.refresh()

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.')
    } finally {
      setLoading(false)
    }
  }

  async function deleteProduct() {
    if (!selected) return

    setLoading(true)
    setError('')

    const { error } = await supabase
      .from('stock_batches')
      .update({
        quantity: 0,
        status: 'discarded',
        updated_at: new Date().toISOString(),
      })
      .eq('id', selected.id)
      .eq('household_id', householdId)

    if (error) {
      setLoading(false)
      setError(error.message)
      return
    }

    try {
      // A product can still have active batches in another location.
      const { data: remainingBatches, error: remainingError } = await supabase
        .from('stock_batches')
        .select('id')
        .eq('household_id', householdId)
        .eq('product_id', selected.product_id)
        .eq('status', 'active')
        .limit(1)

      if (remainingError) throw remainingError

      // Keep the category while this product is still in stock elsewhere.
      if (!remainingBatches?.length && selected.product.category_id) {
        const categoryId = selected.product.category_id

        // Keep the product record (older batches may refer to it), but remove
        // its category assignment once it is no longer in active inventory.
        const { error: detachError } = await supabase
          .from('products')
          .update({ category: null, category_id: null })
          .eq('id', selected.product_id)
          .eq('household_id', householdId)

        if (detachError) throw detachError

        await deleteCategoryIfUnused(supabase, householdId, categoryId)
      }
    } catch (cleanupError) {
      setLoading(false)
      setError(
        `Bestandseintrag wurde gelöscht, aber die Kategorie konnte nicht automatisch bereinigt werden: ${
          cleanupError instanceof Error
            ? cleanupError.message
            : 'Unbekannter Fehler'
        }`
      )
      return
    }

    setLoading(false)
    closeModal()
    router.refresh()
  }

  const fieldClass =
    'w-full rounded-xl border border-gray-200 bg-white p-3 outline-none focus:border-green-700 focus:ring-1 focus:ring-green-700'

  return (
    <>
      {/* Suche und Filter */}
      <div className="mb-6 space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={19}/>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Produkte suchen..."
              className="w-full rounded-xl border bg-white py-3 pl-10 pr-4 outline-none focus:border-green-700"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2 rounded-xl border bg-white px-4"
          >
            <SlidersHorizontal size={19}/>
            <span className="hidden sm:inline">Filter</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            const currentIndex = EXPIRY_FILTERS.findIndex(
              filter => filter.value === expiryFilter
            )
            const nextFilter = EXPIRY_FILTERS[
              (currentIndex + 1) % EXPIRY_FILTERS.length
            ]
            setExpiryFilter(nextFilter.value)
          }}
          aria-label={`Ablauffilter: ${EXPIRY_FILTERS.find(filter => filter.value === expiryFilter)?.label}. Zum nächsten Status wechseln.`}
          className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-sm transition-colors ${
            expiryFilter === 'all'
              ? 'border-[#E1E4DA] bg-white text-[#526052] hover:border-[#9BAA94]'
              : 'border-[#A8B69F] bg-[#EDF1E9] text-[#294735]'
          }`}
        >
          <span className="flex items-center gap-2">
            <CalendarClock size={17} />
            <span className="font-medium">Ablauf: {EXPIRY_FILTERS.find(filter => filter.value === expiryFilter)?.label}</span>
          </span>
          <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#71806F]">Weiter <ChevronRight size={15} /></span>
        </button>

        {showFilters && (
          <div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2">
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className={fieldClass}
            >
              <option value="">Alle Kategorien</option>
              {categories.map(category => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <select
              value={locationFilter}
              onChange={e => setLocationFilter(e.target.value)}
              className={fieldClass}
            >
              <option value="">Alle Lagerorte</option>
              {locations.map(location => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setCategoryFilter('')
                setLocationFilter('')
                setExpiryFilter('all')
                setSearch('')
              }}
              className="text-sm text-green-800 sm:col-span-2"
            >
              Filter zurücksetzen
            </button>
          </div>
        )}

        <p className="text-sm text-gray-500">
          {filteredItems.length} von {initialItems.length} Bestandseinträgen
        </p>
      </div>

      {/* Produktliste */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border bg-white p-12 text-center">
            <Package className="mx-auto text-gray-400" size={40}/>
            <h2 className="mt-4 font-semibold text-[#294735]">
              Keine Produkte gefunden
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              Ändere deine Suche oder Filter.
            </p>
          </div>
        ) : (
          groupedItems.map(group => (
            <section key={group.label || 'all-expiry-items'} className="space-y-3">
              {group.label && (
                <div className="flex items-center gap-3 px-1 pt-3 first:pt-0">
                  <h3 className="text-sm font-semibold tracking-wide text-[#526052]">
                    {group.label}
                  </h3>
                  <div className="h-px flex-1 bg-[#E1E4DA]" />
                  <span className="text-xs tabular-nums text-[#879084]">
                    {group.items.length}
                  </span>
                </div>
              )}

              {group.items.map(item => {
                const status = getExpiryStatus(item)
                const location = locations.find(
                  l => l.id === item.location_id
                )

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openProduct(item)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E6E7DF] bg-white p-5 text-left transition hover:border-[#315B43] hover:shadow-sm"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {item.product.image_url ? (
                        <img
                          src={item.product.image_url}
                          alt=""
                          className="h-14 w-14 rounded-lg bg-white object-contain"
                        />
                      ) : (
                        <div className="rounded-lg bg-[#EDF1E9] p-3 text-[#315B43]">
                          <Package size={24}/>
                        </div>
                      )}

                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-[#294735]">
                          {item.product.name}
                        </h3>
                        <p className="text-sm text-gray-500">
                          {item.product.brand || ''}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {location?.name || ''}
                          {item.product.category
                            ? ` · ${item.product.category}`
                            : ''}
                        </p>
                        <p className={`mt-1 text-xs font-medium ${status.color}`}>
                          {status.label}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-semibold text-[#294735]">
                        {item.quantity} {item.quantity_unit}
                      </p>
                      <Pencil size={15} className="ml-auto mt-2 text-gray-400"/>
                    </div>
                  </button>
                )
              })}
            </section>
          ))
        )}
      </div>

      {/* Produkt-Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-6"
          onMouseDown={e => {
            if (e.target === e.currentTarget) closeModal()
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            className="my-auto w-full max-w-2xl rounded-2xl bg-[#F9F9F5] shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-2xl border-b bg-white p-5">
              <div>
                <h2 id="product-modal-title" className="text-xl font-bold text-[#294735]">
                  Produkt bearbeiten
                </h2>
                <p className="text-sm text-gray-500">
                  Alle Produkt- und Bestandsdaten
                </p>
              </div>

              <button type="button" onClick={closeModal} className="rounded-full p-2 hover:bg-gray-100">
                <X size={22}/>
              </button>
            </div>

            <form onSubmit={saveProduct} className="space-y-5 p-5 sm:p-7">
              {selected.product.image_url && (
                <div className="flex justify-center">
                  <img
                    src={selected.product.image_url}
                    alt={selected.product.name}
                    className="h-28 w-28 rounded-xl bg-white object-contain"
                  />
                </div>
              )}

              <h3 className="font-semibold text-[#294735]">
                Produktinformationen
              </h3>

              {[
                ['Produktname', 'name'],
                ['Marke', 'brand'],
                ['Barcode', 'barcode'],
              ].map(([label, key]) => (
                <div key={key}>
                  <label className="mb-2 block text-sm font-medium">{label}</label>
                  <input
                    className={fieldClass}
                    value={form[key as keyof typeof form]}
                    onChange={e => setForm({
                      ...form,
                      [key]: e.target.value,
                    })}
                  />
                </div>
              ))}

              <div>
                <label className="mb-2 block text-sm font-medium">Kategorie</label>
                <CategorySelect
                  key={categoryRevision}
                  householdId={householdId}
                  suggestedName={form.category}
                  onChange={(id, name) => {
                    setCategoryId(id)
                    setForm(previous => ({ ...previous, category: name }))
                  }}
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Verpackungsgröße
                </label>
                <input
                  className={fieldClass}
                  value={form.packageSize}
                  onChange={e => setForm({
                    ...form,
                    packageSize: e.target.value,
                  })}
                />
              </div>

              <div className="border-t pt-5">
                <h3 className="mb-4 font-semibold text-[#294735]">Bestand</h3>

                <label className="mb-2 block text-sm font-medium">Anzahl</label>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  className={fieldClass}
                  value={form.quantity}
                  onChange={e => setForm({ ...form, quantity: e.target.value })}
                />

                <label className="mb-2 mt-4 block text-sm font-medium">Einheit</label>
                <select
                  className={fieldClass}
                  value={form.unit}
                  onChange={e => setForm({ ...form, unit: e.target.value })}
                >
                  {['Stück', 'Packungen', 'Gramm', 'Kilogramm', 'Milliliter', 'Liter', 'Gläser', 'Dosen', 'Beutel'].map(u => (
                    <option key={u}>{u}</option>
                  ))}
                </select>

                <label className="mb-2 mt-4 block text-sm font-medium">Lagerort</label>
                <select
                  className={fieldClass}
                  value={form.locationId}
                  onChange={e => setForm({ ...form, locationId: e.target.value })}
                >
                  {locations.map(location => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="border-t pt-5">
                <h3 className="mb-4 font-semibold text-[#294735]">Haltbarkeit</h3>

                <select
                  className={fieldClass}
                  value={form.expiryType}
                  onChange={e => setForm({
                    ...form,
                    expiryType: e.target.value,
                    expiresOn: e.target.value === 'none' ? '' : form.expiresOn,
                  })}
                >
                  <option value="best_before">Mindesthaltbarkeitsdatum</option>
                  <option value="use_by">Verbrauchsdatum</option>
                  <option value="none">Kein Ablaufdatum</option>
                </select>

                {form.expiryType !== 'none' && (
                  <DateWheelPicker
                    value={form.expiresOn}
                    onChange={value => setForm({ ...form, expiresOn: value })}
                    onClear={() => setForm(previous => ({
                      ...previous,
                      expiryType: 'none',
                      expiresOn: '',
                    }))}
                    clearLabel={form.expiryType === 'best_before' ? 'MHD entfernen' : 'Verbrauchsdatum entfernen'}
                    required
                  />
                )}

                <label className="mb-2 mt-4 block text-sm font-medium">Geöffnet am</label>
                <DateWheelPicker
                  value={form.openedAt}
                  onChange={value => setForm(previous => ({
                    ...previous,
                    openedAt: value,
                  }))}
                  onClear={() => setForm(previous => ({
                    ...previous,
                    openedAt: '',
                    openedConsumeBy: '',
                  }))}
                  clearLabel="Öffnungsdatum entfernen"
                />

                <label className="mb-2 mt-4 block text-sm font-medium">
                  Nach dem Öffnen verbrauchen bis
                </label>
                <DateWheelPicker
                  value={form.openedConsumeBy}
                  onChange={value => setForm({
                    ...form,
                    openedConsumeBy: value,
                  })}
                  min={form.openedAt || undefined}
                  disabled={!form.openedAt}
                  onClear={() => setForm(previous => ({
                    ...previous,
                    openedConsumeBy: '',
                  }))}
                  clearLabel="Verbrauchsdatum entfernen"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              {confirmDelete && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                  <p className="font-medium text-red-800">
                    Diesen Bestandseintrag wirklich löschen?
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={deleteProduct}
                      className="rounded-lg bg-red-600 px-4 py-2 text-white"
                    >
                      Ja, löschen
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border px-4 py-2"
                    >
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse justify-between gap-3 border-t pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={loading || confirmDelete}
                  className="flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={18}/>
                  Bestand löschen
                </button>

                <div className="flex gap-2">
                  <button type="button" onClick={closeModal} className="flex-1 rounded-xl border px-5 py-3">
                    Abbrechen
                  </button>

                  <button type="submit" disabled={loading} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#315B43] px-5 py-3 text-white disabled:opacity-50">
                    <Save size={18}/>
                    {loading ? 'Speichern...' : 'Speichern'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}