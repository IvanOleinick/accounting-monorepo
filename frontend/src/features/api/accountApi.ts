import type {Credentials, UserData, UserProfile} from '../../utils/types'

const baseUrl = (import.meta.env.VITE_API_URL?.trim() || 'http://localhost:8080').replace(/\/+$/, '')

export class AccountError extends Error {
    readonly status: number

    constructor(status: number, message: string) {
        super(message)
        this.status = status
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

    let response: Response
    try {
        response = await fetch(`${baseUrl}/account/${path}`, {
            method,
            headers,
            credentials: 'include',
            body: body ? JSON.stringify(body) : undefined,
        })
    } catch {
        throw new AccountError(0, 'Cannot reach the server. Check your connection and try again.')
    }

    if (!response.ok) {
        const {status} = response
        if (status >= 500) {
            throw new AccountError(status, 'The service is temporarily unavailable. Please try again.')
        }
        const error = await response.json().catch(() => null)
        const message = typeof error?.message === 'string' && error.message.trim()
        throw new AccountError(status, message || fallbackErrors[status] || 'Request failed. Please try again.')
    }
    return response
}

async function readProfile(response: Response): Promise<UserProfile> {
    const data = await response.json().catch(() => null)
    if (!data || typeof data.login !== 'string' || typeof data.firstName !== 'string'
        || typeof data.lastName !== 'string' || !Array.isArray(data.roles)
        || !data.roles.every((role: unknown) => typeof role === 'string')) {
        throw new AccountError(0, 'The server returned an invalid profile. Please try again.')
    }
    // Only these fields may be passed to Redux.
    const {login, firstName, lastName, roles} = data
    return {login, firstName, lastName, roles}
}

export const getSession = () => request('me', 'GET').then(readProfile)

export const signIn = (credentials: Credentials) =>
    request('login', 'POST', credentials).then(readProfile)

export const register = (details: Credentials & UserData) =>
    request('register', 'POST', details).then(readProfile)

export const updateUser = (login: string, names: UserData) =>
    request(`user/${encodeURIComponent(login)}`, 'PATCH', names).then(readProfile)

export const changePassword = (oldPassword: string, newPassword: string) =>
    request('password', 'PATCH', {oldPassword, newPassword})

export const logout = () => request('logout', 'POST')
