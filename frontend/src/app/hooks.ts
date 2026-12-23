import {useRef, useState} from 'react'
import {useDispatch, useSelector} from 'react-redux'
import {AccountError} from '../features/api/accountApi'
import {demo} from '../features/demo'
import {restoreSession, sessionExpired} from '../features/user/userSlice'
import type {RootState, AppDispatch} from './store'

export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()

export function useAccountRequest() {
    const dispatch = useAppDispatch()
    const signedIn = useAppSelector(state => !!state.user.profile)
    const inFlight = useRef(false)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')

    const run = async (operation: () => Promise<void>) => {
        if (inFlight.current) return
        inFlight.current = true
        setPending(true)
        setError('')
        try {
            await operation()
        } catch (cause) {
            if (demo && cause instanceof AccountError
                && ((cause.status === 401 && (signedIn || cause.demoExpiresAt === null))
                || (cause.status === 409 && cause.demoExpiresAt !== null))) {
                // Another tab may have signed out or started a demo in this browser.
                await dispatch(restoreSession())
            } else if (signedIn && cause instanceof AccountError && cause.status === 401) {
                dispatch(sessionExpired())
            } else {
                setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.')
            }
        } finally {
            inFlight.current = false
            setPending(false)
        }
    }

    return {run, pending, error, clearError: () => setError('')}
}
