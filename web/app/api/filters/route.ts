import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { compareCourseAvailability } from '@/lib/course-catalog-search'

export const dynamic = 'force-dynamic'

const CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400' }
const NO_STORE = { 'Cache-Control': 'no-store' }

function listResponse(list: unknown[]) {
    return NextResponse.json(list, { headers: list.length > 0 ? CACHE_HEADERS : NO_STORE })
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams
    const type = searchParams.get('type')
    const state = searchParams.get('state')
    const city = searchParams.get('city')
    const university = searchParams.get('university')

    try {
        if (!['states', 'cities', 'universities', 'courses'].includes(type || '')) {
            return NextResponse.json({ error: 'Invalid type' }, { status: 400 })
        }
        if (type === 'cities' && !state) return NextResponse.json([], { status: 400 })
        if (type === 'universities' && (!state || !city)) {
            return NextResponse.json([], { status: 400 })
        }
        if (type === 'courses' && (!state || !city || !university)) {
            return NextResponse.json([], { status: 400 })
        }

        const catalogResult = await supabase.getCourseCatalog()
        if (catalogResult.error || !catalogResult.data) throw new Error(catalogResult.error || 'Catalog unavailable')
        const courses = catalogResult.data

        if (type === 'states') {
            const states = Array.from(new Set(courses.map(course => course.state).filter(Boolean))).sort()
            return listResponse(states)
        }

        if (type === 'cities') {
            const cities = Array.from(new Set(
                courses
                    .filter(course => course.state === state)
                    .map(course => course.city)
                    .filter((city): city is string => Boolean(city))
            )).sort((left, right) => left.localeCompare(right, 'pt-BR'))
            return listResponse(cities)
        }

        if (type === 'universities') {
            const universities = Array.from(new Set(
                courses
                    .filter(course => course.state === state && course.city === city)
                    .map(course => course.university)
                    .filter((institution): institution is string => Boolean(institution))
            )).sort((left, right) => left.localeCompare(right, 'pt-BR'))
            return listResponse(universities)
        }

        if (type === 'courses') {
            const matchingCourses = courses
                .filter(course => (
                    course.state === state
                    && course.city === city
                    && course.university === university
                ))
                .sort((a, b) => (
                    compareCourseAvailability(a, b)
                    || a.name.localeCompare(b.name, 'pt-BR')
                    || a.code - b.code
                    || a.id - b.id
                ))
                .map(({ id, code, name, degree, campus, schedule }) => ({
                    id,
                    code,
                    name,
                    degree,
                    campus,
                    schedule,
                }))

            return listResponse(matchingCourses)
        }

        return NextResponse.json({ error: 'Invalid type' }, { status: 400 })

    } catch (error) {
        console.error('Filter API Error:', error)
        return NextResponse.json(
            { error: 'Não foi possível carregar os filtros neste momento.' },
            { status: 502, headers: NO_STORE }
        )
    }
}
