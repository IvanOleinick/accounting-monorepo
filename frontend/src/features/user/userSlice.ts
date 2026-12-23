import {createAsyncThunk, createSlice, type PayloadAction} from '@reduxjs/toolkit'
import {AccountError, getSession} from '../api/accountApi'
import type {AccountSession} from '../../utils/types'

type Session = AccountSession & {
    status: 'checking' | 'ready' | 'expired' | 'unavailable' | 'rateLimited'
}

const initialState: Session = {profile: null, demoExpiresAt: null, status: 'checking'}

// Only the session check uses a thunk. Form credentials stay outside actions.
export const restoreSession = createAsyncThunk('user/restore', async (_, {rejectWithValue}) => {
    try {
        return await getSession()
    } catch (error) {
        return rejectWithValue(error instanceof AccountError && error.status === 429
            ? 'rateLimited' : 'unavailable')
    }
})

const userSlice = createSlice({
    name: 'user',
    initialState,
    reducers: {
        setProfile: (_, action: PayloadAction<AccountSession>) => ({
            ...action.payload,
            status: 'ready' as const,
        }),
        signedOut: (state): Session => ({...initialState, status: 'ready', demoExpiresAt: state.demoExpiresAt}),
        sessionExpired: (): Session => ({...initialState, status: 'expired'}),
        demoReset: (): Session => ({...initialState, status: 'ready'}),
    },
    extraReducers: builder => {
        builder
            .addCase(restoreSession.pending, state => {
                state.status = 'checking'
            })
            .addCase(restoreSession.fulfilled, (_, action): Session => ({...action.payload, status: 'ready'}))
            .addCase(restoreSession.rejected, (state, action) => {
                state.status = action.payload === 'rateLimited' ? 'rateLimited' : 'unavailable'
            })
    },
})

export default userSlice.reducer
export const {setProfile, signedOut, sessionExpired, demoReset} = userSlice.actions
