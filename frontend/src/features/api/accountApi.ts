import type {Credentials, UserData, AccountSession} from '../../utils/types'
import {demo, demoDeadline} from '../demo'

const baseUrl = demo ? '' : (import.meta.env.VITE_API_URL?.trim() || 'http://localhost:8080').replace(/\/+$/, '')

// Public record identifier, never a session credential. Other tabs can replace
// the shared cookies without replacing this tab's currently displayed profile.
let displayedDemoId: string | null = null

function demoChannel() {
    if (!demo || typeof window === 'undefined' || !('BroadcastChannel' in window)) return
    try {
        return new BroadcastChannel('account-demo')
    } catch {
        // Privacy settings can block cross-tab messaging. Writes still check the ID.
        return
    }
}
const changes = demoChannel()

export function watchDemoChanges(refresh: () => void) {
    if (!changes) return
    const check = (event: MessageEvent) => {
        if (displayedDemoId && event.data === displayedDemoId) refresh()
    }
    changes.addEventListener('message', check)
    return () => changes.removeEventListener('message', check)
}

export class AccountError extends Error {
    readonly status: number
    readonly demoExpiresAt: number | null

    constructor(status: number, message: string, demoExpiresAt: number | null = null) {
        super(message)
        this.status = status
        this.demoExpiresAt = demoExpiresAt
    }
}

const fallbackErrors: Record<number, string> = {
    400: 'Check the information you entered and try again.',
    401: 'Your login or password is incorrect.',
    403: 'You do not have permission to make this change.',
    409: 'That login is already taken. Choose a different login.',
    429: 'Too many attempts. Please wait before trying again.',
}

async function request(path: string, method: 'GET' | 'POST' | 'PATCH', body?: object) {
    const headers = new Headers()
    if (method !== 'GET') headers.set('X-Requested-With', 'XMLHttpRequest')
    if (body) headers.set('Content-Type', 'application/json')
    const targetId = displayedDemoId
    if (demo && method !== 'GET' && path !== 'register' && targetId) headers.set('X-Demo-Id', targetId)

    let response: Response
    try {
        response = await fetch(`${baseUrl}/account/${path}`, {
            method,
            headers,
            credentials: demo ? 'same-origin' : 'include',
            ...(demo && {mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(90_000)}),
            body: body ? JSON.stringify(body) : undefined,
        })
    } catch (error) {
        if (demo && error instanceof DOMException && error.name === 'TimeoutError') {
            throw new AccountError(0, 'The demo server took too long. Reload the page and try again.')
        }
        throw new AccountError(0, 'Cannot reach the server. Check your connection and try again.')
    }

    if (demo) {
        if ((path === 'me' && (response.ok || response.status === 401)) || (path === 'register' && response.ok)) {
            displayedDemoId = response.headers.get('X-Demo-Id')
        }
        if (response.ok && (path === 'logout' || path === 'reset')) {
            if (targetId) changes?.postMessage(targetId)
            if (path === 'reset' && targetId === displayedDemoId) displayedDemoId = null
        }
    }

    if (!response.ok) {
        const {status} = response
        if (status >= 500) {
            throw new AccountError(status, 'The service is temporarily unavailable. Please try again.')
        }
        const error = await response.json().catch(() => null)
        const message = typeof error?.message === 'string' && error.message.trim()
        throw new AccountError(status, message || fallbackErrors[status] || 'Request failed. Please try again.',
            demoDeadline(response))
    }
    return response
}

async function readProfile(response: Response): Promise<AccountSession> {
    const data = await response.json().catch(() => null)
    if (!data || typeof data.login !== 'string' || typeof data.firstName !== 'string'
        || typeof data.lastName !== 'string' || !Array.isArray(data.roles)
        || !data.roles.every((role: unknown) => typeof role === 'string')) {
        throw new AccountError(0, 'The server returned an invalid profile. Please try again.')
    }
    const demoExpiresAt = demoDeadline(response)
    if (demo && (!displayedDemoId || response.headers.get('X-Demo-Id') !== displayedDemoId || demoExpiresAt === null)) {
        throw new AccountError(0, 'Could not verify the demo session. Please reload the page.')
    }
    // Only these fields may be passed to Redux.
    const {login, firstName, lastName, roles} = data
    return {profile: {login, firstName, lastName, roles}, demoExpiresAt}
}

export async function getSession(): Promise<AccountSession> {
    try {
        return await request('me', 'GET').then(readProfile)
    } catch (error) {
        // A signed-out demo can still be resumed until its original expiry.
        if (error instanceof AccountError && error.status === 401) {
            return {profile: null, demoExpiresAt: error.demoExpiresAt}
        }
        throw error
    }
}

export const signIn = (credentials: Credentials) =>
    request('login', 'POST', credentials).then(readProfile)

export async function register(details: Credentials & UserData) {
    const created = await request('register', 'POST', details)
    if (!demo) return readProfile(created)
    // A successful POST alone cannot tell whether the browser accepted both cookies.
    const current = await getSession()
    if (!current.profile && current.demoExpiresAt === null) {
        throw new AccountError(0, 'Could not start the demo. Allow cookies for this site and try again.')
    }
    if (!current.profile || created.headers.get('X-Demo-Id') !== displayedDemoId) {
        throw new AccountError(409, 'The demo changed in another tab.', current.demoExpiresAt)
    }
    return current
}

export const updateUser = (login: string, names: UserData) =>
    request(`user/${encodeURIComponent(login)}`, 'PATCH', names).then(readProfile)

export const changePassword = (oldPassword: string, newPassword: string) =>
    request('password', 'PATCH', {oldPassword, newPassword})

export const logout = () => request('logout', 'POST')

export const resetDemo = () => request('reset', 'POST')
