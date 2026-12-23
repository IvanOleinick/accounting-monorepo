export const passwordHint = 'Use at least 15 characters, up to 72 bytes in UTF-8.'

export function validateLogin(login: string) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,47}$/.test(login)) {
        throw new Error('Use 3–48 letters (A–Z), numbers, dots, underscores or hyphens. Start with a letter or number.')
    }
}

export function validatePassword(password: string) {
    if (Array.from(password).length < 15 || new TextEncoder().encode(password).length > 72) {
        throw new Error(passwordHint)
    }
}

export function readNames(data: FormData) {
    const firstName = String(data.get('firstName') ?? '').trim()
    const lastName = String(data.get('lastName') ?? '').trim()
    if (!firstName || !lastName || Array.from(firstName).length > 80 || Array.from(lastName).length > 80) {
        throw new Error('Enter a first name and a last name, each between 1 and 80 characters.')
    }
    return {firstName, lastName}
}
