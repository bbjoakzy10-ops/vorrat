'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import BarcodeScanner from '@/components/scanner/barcode-scanner'
import CategorySelect from '@/components/inventory/category-select'
import DateWheelPicker from '@/components/ui/date-wheel-picker'
import { deleteCategoryIfUnused } from '@/lib/categories'

export default function ProductForm({
  householdId,
  locationId,
  locationName,
}: {
  householdId: string
  locationId: string
  locationName: string
}) {
  const supabase = createClient()
  const router = useRouter()

  const [name, setName] = useState('')
  const [barcode, setBarcode] = useState('')
  const [brand, setBrand] = useState('')
  const [category, setCategory] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [categoryRevision, setCategoryRevision] = useState(0)
  const [packageSize, setPackageSize] = useState('')
  const [imageUrl, setImageUrl] = useState('')

  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState('Stück')

  const [expiryType, setExpiryType] = useState('best_before')
  const [expiresOn, setExpiresOn] = useState('')
  const [openedAt, setOpenedAt] = useState('')
  const [openedConsumeBy, setOpenedConsumeBy] = useState('')

  const [loading, setLoading] = useState(false)
  const [lookupMessage, setLookupMessage] = useState('')
  const [error, setError] = useState('')

  async function lookupBarcode(value: string) {
    setBarcode(value)
    setError('')
    setLookupMessage('Produkt wird gesucht...')

    try {
      const response = await fetch(
        `/api/products/lookup/${encodeURIComponent(value)}`
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Produktabfrage fehlgeschlagen.')
      }

      if (!data.found) {
        setLookupMessage(
          'Produkt nicht gefunden. Bitte manuell ausfüllen.'
        )
        return
      }

      setName(data.product.name || '')
      setBrand(data.product.brand || '')
      setCategory(data.product.category || '')
      setCategoryId(null)
      setPackageSize(data.product.packageSize || '')
      setImageUrl(data.product.imageUrl || '')

      // Kategorie-Auswahl neu laden und Vorschlag übernehmen
      setCategoryRevision(previous => previous + 1)

      setLookupMessage(
        'Produkt gefunden! Angaben bitte überprüfen.'
      )
    } catch (err) {
      setLookupMessage('')
      setError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Suchen.'
      )
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const cleanName = name.trim()
    const cleanBarcode = barcode.trim()
    const cleanBrand = brand.trim()
    const cleanPackageSize = packageSize.trim()
    const cleanCategory = category.trim()

    const amount = Number(quantity)

    if (!cleanName || !Number.isFinite(amount) || amount <= 0) {
      setError('Bitte Produktname und Menge überprüfen.')
      return
    }

    if (cleanCategory && !categoryId) {
      setError('Bitte die Kategorie zuerst auswählen oder erstellen.')
      return
    }

    if (expiryType !== 'none' && !expiresOn) {
      setError('Bitte Ablaufdatum angeben.')
      return
    }

    if (openedConsumeBy && !openedAt) {
      setError('Bitte Öffnungsdatum angeben.')
      return
    }

    if (openedConsumeBy && openedConsumeBy < openedAt) {
      setError('Verbrauchsdatum liegt vor dem Öffnungsdatum.')
      return
    }

    setLoading(true)

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()

      if (authError || !user) {
        throw new Error('Bitte erneut anmelden.')
      }

      let productId: string | null = null
      let previousCategoryId: string | null = null

      // Vorhandenes Produkt suchen
      if (cleanBarcode) {
        const { data: existing, error: existingError } =
          await supabase
            .from('products')
            .select('id, category_id')
            .eq('household_id', householdId)
            .eq('barcode', cleanBarcode)
            .maybeSingle()

        if (existingError) throw existingError

        productId = existing?.id || null
        previousCategoryId = existing?.category_id || null
      }

      // Produkt aktualisieren oder neu erstellen
      if (productId) {
        const { error: updateProductError } = await supabase
          .from('products')
          .update({
            name: cleanName,
            brand: cleanBrand || null,
            category: cleanCategory || null,
            category_id: categoryId,
            package_size: cleanPackageSize || null,
            image_url: imageUrl || null,
          })
          .eq('id', productId)
          .eq('household_id', householdId)

        if (updateProductError) throw updateProductError

        if (previousCategoryId && previousCategoryId !== categoryId) {
          await deleteCategoryIfUnused(
            supabase,
            householdId,
            previousCategoryId
          )
        }
      } else {
        const { data: product, error: productError } =
          await supabase
            .from('products')
            .insert({
              household_id: householdId,
              barcode: cleanBarcode || null,
              name: cleanName,
              brand: cleanBrand || null,
              category: cleanCategory || null,
              category_id: categoryId,
              package_size: cleanPackageSize || null,
              image_url: imageUrl || null,
              created_by: user.id,
            })
            .select('id')
            .single()

        if (productError) throw productError

        productId = product.id
      }

      const expiryDate =
        expiryType === 'none' ? null : expiresOn || null

      const openedDate = openedAt || null
      const consumeDate = openedConsumeBy || null

      // Passenden Batch suchen
      let query = supabase
        .from('stock_batches')
        .select('id, quantity')
        .eq('household_id', householdId)
        .eq('product_id', productId)
        .eq('location_id', locationId)
        .eq('expiry_type', expiryType)
        .eq('quantity_unit', unit)
        .eq('status', 'active')

      query = expiryDate
        ? query.eq('expires_on', expiryDate)
        : query.is('expires_on', null)

      query = openedDate
        ? query.eq('opened_at', openedDate)
        : query.is('opened_at', null)

      query = consumeDate
        ? query.eq('opened_consume_by', consumeDate)
        : query.is('opened_consume_by', null)

      const { data: batch, error: batchError } =
        await query.maybeSingle()

      if (batchError) throw batchError

      // Vorhandenen Batch erhöhen
      if (batch) {
        const { error: updateError } = await supabase
          .from('stock_batches')
          .update({
            quantity: Number(batch.quantity) + amount,
            updated_at: new Date().toISOString(),
          })
          .eq('id', batch.id)

        if (updateError) throw updateError
      } else {
        // Neuen Batch erstellen
        const { error: insertError } = await supabase
          .from('stock_batches')
          .insert({
            household_id: householdId,
            product_id: productId,
            location_id: locationId,
            quantity: amount,
            quantity_unit: unit,
            expiry_type: expiryType,
            expires_on: expiryDate,
            opened_at: openedDate,
            opened_consume_by: consumeDate,
            created_by: user.id,
          })

        if (insertError) throw insertError
      }

      router.push(`/locations/${locationId}`)
      router.refresh()

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Speichern fehlgeschlagen.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#F5F5EF] p-6 md:p-10">
      <div className="mx-auto max-w-xl">

        <Link
          href={`/locations/${locationId}`}
          className="text-sm text-gray-500"
        >
          ← Zurück zu {locationName}
        </Link>

        <h1 className="mt-8 text-3xl font-bold text-[#294735]">
          Produkt hinzufügen
        </h1>

        {/* Barcode-Scanner */}
        <div className="mt-6">
          <h2 className="mb-3 font-semibold text-[#294735]">
            Barcode scannen
          </h2>

          <BarcodeScanner onDetected={lookupBarcode} />

          {lookupMessage && (
            <p className="mt-3 text-sm text-green-800">
              {lookupMessage}
            </p>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-5"
        >

          {/* Produktbild */}
          {imageUrl && (
            <img
              src={imageUrl}
              alt={name || 'Produkt'}
              className="h-32 w-32 rounded-xl bg-white object-contain"
            />
          )}

          {/* Produktname */}
          <div>
            <label className="mb-2 block text-sm font-medium">
              Produktname *
            </label>

            <input
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="z. B. Senf"
              className="w-full rounded-lg border p-3"
            />
          </div>

          {/* Barcode */}
          <div>
            <label className="mb-2 block text-sm font-medium">
              Barcode
            </label>

            <input
              value={barcode}
              onChange={e => setBarcode(e.target.value)}
              className="w-full rounded-lg border p-3"
            />
          </div>

          {/* Marke */}
          <div>
            <label className="mb-2 block text-sm font-medium">
              Marke
            </label>

            <input
              value={brand}
              onChange={e => setBrand(e.target.value)}
              className="w-full rounded-lg border p-3"
            />
          </div>

          {/* Kategorie */}
          <div>
            <label className="mb-2 block text-sm font-medium">
              Kategorie
            </label>

            <CategorySelect
              key={categoryRevision}
              householdId={householdId}
              suggestedName={category}
              onChange={(id, name) => {
                setCategoryId(id)
                setCategory(name)
              }}
            />
          </div>

          {/* Verpackungsgröße */}
          <div>
            <label className="mb-2 block text-sm font-medium">
              Verpackungsgröße
            </label>

            <input
              value={packageSize}
              onChange={e => setPackageSize(e.target.value)}
              placeholder="z. B. 250 ml"
              className="w-full rounded-lg border p-3"
            />
          </div>

          {/* Menge */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Anzahl *
              </label>

              <input
                type="number"
                min="0.001"
                step="0.001"
                required
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                className="w-full rounded-lg border p-3"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Einheit
              </label>

              <select
                value={unit}
                onChange={e => setUnit(e.target.value)}
                className="w-full rounded-lg border p-3"
              >
                {[
                  'Stück',
                  'Packungen',
                  'Gramm',
                  'Kilogramm',
                  'Milliliter',
                  'Liter',
                  'Gläser',
                  'Dosen',
                  'Beutel',
                ].map(u => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Datumsart */}
          <div>
            <label className="mb-2 block text-sm font-medium">
              Datumsart
            </label>

            <select
              value={expiryType}
              onChange={e => setExpiryType(e.target.value)}
              className="w-full rounded-lg border p-3"
            >
              <option value="best_before">
                Mindesthaltbarkeitsdatum
              </option>

              <option value="use_by">
                Verbrauchsdatum
              </option>

              <option value="none">
                Kein Ablaufdatum
              </option>
            </select>
          </div>

          {/* Ablaufdatum */}
          {expiryType !== 'none' && (
            <div>
              <label className="mb-2 block text-sm font-medium">
                Ablaufdatum *
              </label>

              <DateWheelPicker
                value={expiresOn}
                onChange={setExpiresOn}
                onClear={() => {
                  setExpiresOn('')
                  setExpiryType('none')
                }}
                clearLabel={expiryType === 'best_before' ? 'MHD entfernen' : 'Verbrauchsdatum entfernen'}
                required
              />
            </div>
          )}

          {/* Öffnungsdatum */}
          <div className="border-t pt-5">
            <h2 className="font-semibold text-[#294735]">
              Öffnungsdatum (optional)
            </h2>

            <DateWheelPicker
              value={openedAt}
              onChange={setOpenedAt}
              onClear={() => {
                setOpenedAt('')
                setOpenedConsumeBy('')
              }}
              clearLabel="Öffnungsdatum entfernen"
            />

            <label className="mb-2 mt-4 block text-sm font-medium">
              Nach dem Öffnen verbrauchen bis
            </label>

            <DateWheelPicker
              value={openedConsumeBy}
              onChange={setOpenedConsumeBy}
              min={openedAt || undefined}
              disabled={!openedAt}
              onClear={() => setOpenedConsumeBy('')}
              clearLabel="Verbrauchsdatum entfernen"
            />
          </div>

          {/* Fehler */}
          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {/* Speichern */}
          <button
            disabled={loading}
            className="w-full rounded-xl bg-[#315B43] p-4 font-medium text-white hover:bg-[#264936] disabled:opacity-50"
          >
            {loading ? 'Wird gespeichert...' : 'Produkt speichern'}
          </button>

        </form>
      </div>
    </main>
  )
}