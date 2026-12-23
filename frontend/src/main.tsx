import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import {Provider} from 'react-redux'
import {BrowserRouter} from 'react-router'
import App from './App'
import {store} from './app/store'
import {restoreSession} from './features/user/userSlice'
import './index.css'

try {
    // Older clients persisted credentials in this entry. Never deserialize it.
    window.localStorage.removeItem('state')
} catch {
    // Storage may be blocked. Session recovery does not depend on it.
}

void store.dispatch(restoreSession())

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <BrowserRouter>
            <Provider store={store}>
                <App/>
            </Provider>
        </BrowserRouter>
    </StrictMode>,
)
