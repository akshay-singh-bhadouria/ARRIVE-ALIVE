// Only forward the place name. Browser headers, cookies and GPS stay out of the request.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get('q')?.trim()
  if (!q || q.length < 2 || q.length > 160 || !/[\p{L}\p{N}]/u.test(q)) {
    return new Response(null, { status: 400 })
  }
  const params = new URLSearchParams({q, lang: 'en', limit: '8', lat: '23', lon: '79', zoom: '5'})
  try {
    const result = await fetch('https://photon.komoot.io/api/?' + params, {
      headers: { 'User-Agent': 'ArriveAlive/1.0 (+https://arrive-alive-six.vercel.app/)', Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    })
    if (result.status === 429) {
      return new Response(null, { status: 429, headers: { 'Retry-After': result.headers.get('Retry-After') || '60' } })
    }
    if (!result.ok) return new Response(null, { status: 502 })
    const data = await result.json()
    if (!Array.isArray(data?.features)) return new Response(null, { status: 502 })
    return Response.json(data, { headers: { 'Cache-Control': 'public, s-maxage=1800' } })
  } catch (error) {
    return new Response(null, { status: error instanceof Error && error.name === 'TimeoutError' ? 504 : 502 })
  }
}
