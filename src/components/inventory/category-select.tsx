'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Category = {
  id: string
  name: string
}

export default function CategorySelect({
  householdId,
  suggestedName,
  onChange,
}: {
  householdId: string
  suggestedName: string
  onChange: (id: string | null, name: string) => void
}) {
  const supabase = createClient()

  const [categories, setCategories] = useState<Category[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showManager, setShowManager] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const normalize = (value: string) => value.trim().toLowerCase()

  async function loadCategories() {
    setError('')

    const { data, error: loadError } = await supabase
      .from('categories')
      .select('id, name')
      .eq('household_id', householdId)
      .order('name')

    if (loadError) {
      setError(loadError.message)
      setLoading(false)
      return
    }

    const loadedCategories = data || []
    setCategories(loadedCategories)

    if (suggestedName.trim()) {
      const match = loadedCategories.find(
        category => normalize(category.name) === normalize(suggestedName)
      )

      if (match) {
        setSelectedId(match.id)
        onChange(match.id, match.name)
      } else {
        setNewName(suggestedName.trim())
        setCreating(true)
        setSelectedId('')
        onChange(null, '')
      }
    }

    setLoading(false)
  }

  useEffect(() => {
    loadCategories()
    // Die Kategorien werden beim Öffnen bzw. Wechsel des Haushalts geladen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId])

  function selectCategory(id: string) {
    setSelectedId(id)
    const selectedCategory = categories.find(category => category.id === id)
    onChange(id || null, selectedCategory?.name || '')
  }

  async function createCategory() {
    const name = newName.trim()

    if (!name) return

    setError('')

    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      setError('Bitte erneut anmelden, um eine Kategorie zu erstellen.')
      return
    }

    const existing = categories.find(
      category => normalize(category.name) === normalize(name)
    )

    if (existing) {
      setSelectedId(existing.id)
      onChange(existing.id, existing.name)
      setCreating(false)
      setNewName('')
      return
    }

    const { data, error: insertError } = await supabase
      .from('categories')
      .insert({
        household_id: householdId,
        name,
        created_by: user.id,
      })
      .select('id, name')
      .single()

    if (insertError) {
      if (insertError.code === '23505') {
        await loadCategories()
        setError('Diese Kategorie existiert bereits. Bitte auswählen.')
        return
      }

      setError(insertError.message)
      return
    }

    setCategories(previous =>
      [...previous, data].sort((a, b) => a.name.localeCompare(b.name, 'de'))
    )
    setSelectedId(data.id)
    onChange(data.id, data.name)
    setNewName('')
    setCreating(false)
  }

  async function deleteCategory(category: Category) {
    setDeletingId(category.id)
    setError('')

    try {
      // Bestehende Produkte behalten; nur ihre Kategorie-Zuordnung lösen.
      // So bleiben weder Fremdschlüssel noch alte Kategorie-Texte zurück.
      const { error: unlinkError } = await supabase
        .from('products')
        .update({
          category_id: null,
          category: null,
        })
        .eq('household_id', householdId)
        .eq('category_id', category.id)

      if (unlinkError) throw unlinkError

      const { error: deleteError } = await supabase
        .from('categories')
        .delete()
        .eq('household_id', householdId)
        .eq('id', category.id)

      if (deleteError) throw deleteError

      setCategories(previous =>
        previous.filter(item => item.id !== category.id)
      )

      if (selectedId === category.id) {
        setSelectedId('')
        onChange(null, '')
      }

      setConfirmDeleteId(null)
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Die Kategorie konnte nicht gelöscht werden.'
      )
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) {
    return <p className="text-sm text-gray-500">Kategorien laden...</p>
  }

  return (
    <div className="space-y-3">
      <select
        value={selectedId}
        onChange={event => selectCategory(event.target.value)}
        disabled={creating}
        className="w-full rounded-lg border p-3"
      >
        <option value="">Keine Kategorie</option>
        {categories.map(category => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </select>

      {!creating ? (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="text-sm font-medium text-[#315B43] transition hover:text-[#203D2D]"
        >
          + Neue Kategorie erstellen
        </button>
      ) : (
        <div className="space-y-2 rounded-xl border border-[#E1E4DA] bg-[#FBFAF5] p-3">
          <input
            value={newName}
            onChange={event => setNewName(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void createCategory()
              }
            }}
            placeholder="Kategoriename"
            maxLength={60}
            className="w-full rounded-lg border border-[#DDE1D6] bg-white p-3 outline-none focus:border-[#8A9B82]"
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void createCategory()}
              className="rounded-lg bg-[#315B43] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#264936]"
            >
              Erstellen
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false)
                setNewName('')
              }}
              className="rounded-lg border border-[#DDE1D6] px-4 py-2 text-sm text-[#526052] transition hover:bg-white"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {categories.length > 0 && (
        <div className="border-t border-[#E7E9E1] pt-3">
          <button
            type="button"
            onClick={() => {
              setShowManager(value => !value)
              setConfirmDeleteId(null)
            }}
            aria-expanded={showManager}
            className="flex w-full items-center justify-between py-1 text-left text-sm font-medium text-[#526052] transition hover:text-[#294735]"
          >
            <span>Kategorien verwalten ({categories.length})</span>
            {showManager ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
          </button>

          {showManager && (
            <div className="mt-2 space-y-2">
              {categories.map(category => (
                <div
                  key={category.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E8DF] bg-white px-3 py-2.5"
                >
                  <span className="min-w-0 truncate text-sm font-medium text-[#294735]">
                    {category.name}
                  </span>

                  {confirmDeleteId === category.id ? (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={deletingId === category.id}
                        className="rounded-lg px-2 py-1.5 text-xs text-[#687267] hover:bg-[#F4F5F0] disabled:opacity-50"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteCategory(category)}
                        disabled={deletingId === category.id}
                        className="rounded-lg bg-[#8C4739] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#743A30] disabled:opacity-60"
                      >
                        {deletingId === category.id ? 'Löscht...' : 'Löschen'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(category.id)}
                      aria-label={`${category.name} löschen`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#9A6256] transition hover:bg-[#F8EEEA] hover:text-[#843F33]"
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>
              ))}
              <p className="text-xs leading-relaxed text-[#7A8177]">
                Beim Löschen werden zugeordnete Produkte auf „Keine Kategorie“ gesetzt. Die Produkte und ihre Bestandseinträge bleiben erhalten.
              </p>
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
