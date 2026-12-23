import {createAsyncThunk, createSlice, type PayloadAction} from '@reduxjs/toolkit'
import {AccountError, getSession} from '../api/accountApi'
import type {UserProfile} from '../../utils/types'

type Session = {
    profile: UserProfile | null
    status: 'checking' | 'ready' | 'expired' | 'unavailable' | 'rateLimited'
}

const initialState: Session = {profile: null, status: 'checking'}

// Only the session check uses a thunk. Form credentials stay outside actions.
export const restoreSession = createAsyncThunk('user/restore', async (_, {rejectWithValue}) => {
    try {
        return await getSession()
    } catch (error) {
        if (error instanceof AccountError && error.status === 401) return null
        return rejectWithValue(error instanceof AccountError && error.status === 429
            ? 'rateLimited' : 'unavailable')
    }
})

const userSlice = createSlice({
    name: 'user',
    initialState,
    reducers: {
        setProfile: (_, action: PayloadAction<UserProfile>) => ({
            profile: action.payload,
            status: 'ready' as const,
        }),
        signedOut: (): Session => ({profile: null, status: 'ready'}),
        sessionExpired: (): Session => ({profile: null, status: 'expired'}),
    },
    extraReducers: builder => {
        builder
            .addCase(restoreSession.pending, state => {
                state.status = 'checking'
            })
            .addCase(restoreSession.fulfilled, (state, action) => {
                state.profile = action.payload
                state.status = 'ready'
            })
            .addCase(restoreSession.rejected, (state, action) => {
                state.status = action.payload === 'rateLimited' ? 'rateLimited' : 'unavailable'
            })
    },
})

export default userSlice.reducer
export const {setProfile, signedOut, sessionExpired} = userSlice.actions
