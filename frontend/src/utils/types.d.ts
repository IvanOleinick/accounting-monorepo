export interface UserData {
    firstName: string
    lastName: string
}

export interface UserProfile extends UserData {
    login: string
    roles: string[]
}

export interface Credentials {
    login: string
    password: string
}
