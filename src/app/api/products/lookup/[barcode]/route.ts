import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const germanCategories: Record<string, string> = {
  mustards: 'Senf',
  mustard: 'Senf',
  condiments: 'Würzmittel',
  sauces: 'Soßen',
  ketchups: 'Ketchup',
  mayonnaise: 'Mayonnaise',
  'dairy-products': 'Milchprodukte',
  milks: 'Milch',
  yogurts: 'Joghurt',
  cheeses: 'Käse',
  meats: 'Fleisch',
  fish: 'Fisch',
  vegetables: 'Gemüse',
  fruits: 'Obst',
  beverages: 'Getränke',
  juices: 'Säfte',
  pastas: 'Nudeln',
  rice: 'Reis',
  cereals: 'Getreideprodukte',
  snacks: 'Snacks',
  chocolates: 'Schokolade',
  'frozen-foods': 'Tiefkühlprodukte',
  'canned-foods': 'Konserven',
  'food-spreads': 'Brotaufstriche',
}

function translateCategory(value: string) {
  const slug = value
    .split(':')
    .pop()
    ?.toLowerCase()
    .trim() || ''

  return germanCategories[slug] || ''
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ barcode: string }> }
) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json(
      { error: 'Nicht angemeldet' },
      { status: 401 }
    )
  }

  const { barcode } = await params

  if (!/^\d{8,14}$/.test(barcode)) {
    return NextResponse.json(
      { error: 'Ungültiger Barcode' },
      { status: 400 }
    )
  }

  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_de,brands,image_url,quantity,categories_hierarchy`,
      {
        headers: {
          'User-Agent': 'Vorrat/1.0',
        },
        cache: 'no-store',
      }
    )

    if (!response.ok) {
      throw new Error('Produktdatenbank nicht erreichbar.')
    }

    const data = await response.json()

    if (data.status !== 1 || !data.product) {
      return NextResponse.json({ found: false })
    }

    const product = data.product

    const hierarchy = product.categories_hierarchy || []
    const lastCategory = hierarchy[hierarchy.length - 1] || ''

    return NextResponse.json({
      found: true,
      product: {
        barcode,
        name: product.product_name_de || product.product_name || '',
        brand: product.brands || '',
        imageUrl: product.image_url || '',
        packageSize: product.quantity || '',
        category: translateCategory(lastCategory),
      },
    })
  } catch {
    return NextResponse.json(
      { error: 'Produktabfrage fehlgeschlagen.' },
      { status: 502 }
    )
  }
}