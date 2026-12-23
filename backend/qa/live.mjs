// Run only against a temporary local database. No credentials are read from the environment.
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

function localOrigin(value) {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Expected a loopback origin');
    }
    return url.origin;
}

// Node fetch has no browser cookie jar. Keep only this run's session in memory.
function rememberSession(headers, previous) {
    const cookies = headers.getSetCookie?.() ?? [headers.get('set-cookie')];
    let cookie = previous;
    let issued = false;
    for (const raw of cookies) {
        if (!raw) continue;
        const [pair, ...attributes] = raw.split(';').map(part => part.trim());
        const name = pair.split('=', 1)[0];
        const expired = pair === name + '=' || attributes.some(attr =>
            /^max-age=0$/i.test(attr) ||
            (/^expires=/i.test(attr) && Date.parse(attr.slice(8)) <= Date.now()));
        if (expired && cookie.startsWith(name + '=')) {
            cookie = '';
        } else if (!expired && attributes.some(attr => /^httponly$/i.test(attr))) {
            cookie = pair;
            issued = true;
        }
    }
    return { cookie, issued };
}

export async function runChecks(call, api, origin, log = console.log) {
    const base = localOrigin(api);
    const site = localOrigin(origin);
    const login = 'qa' + randomUUID().replaceAll('-', '').slice(0, 16);
    const account = '/account/user/' + login;
    const password = randomUUID();
    const newPassword = randomUUID();
    const initial = { firstName: 'Demo', lastName: 'User' };
    const edited = { firstName: 'Alex', lastName: 'Example' };
    const signup = { login, password, ...initial };
    let cookie = '';
    let passed = 0;
    let failed = 0;

    function report(label, ok, status) {
        if (ok) passed++;
        else failed++;
        log((ok ? 'OK   ' : 'FAIL ') + label + (status ? ' (HTTP ' + status + ')' : ' (нет ответа)'));
    }

    // A secondary failure must not stop later scenarios or prevent cleanup.
    // Do not log headers, payloads, server messages or exception contents.
    async function test(label, method, path, body, expected, validate = () => true) {
        const headers = { Origin: site };
        const write = !['GET', 'OPTIONS'].includes(method);
        if (method === 'OPTIONS') {
            headers['Access-Control-Request-Method'] = 'POST';
            headers['Access-Control-Request-Headers'] = 'content-type,x-requested-with';
        } else if (cookie) {
            headers.Cookie = cookie;
        }
        if (write) {
            headers['X-Requested-With'] = 'XMLHttpRequest';
            headers['Content-Type'] = 'application/json';
        }
        let status;
        try {
            const response = await call(base + path, {
                method, headers,
                body: write ? JSON.stringify(body ?? {}) : undefined,
                redirect: 'error',
                signal: AbortSignal.timeout(10000),
            });
            status = response.status;
            const session = rememberSession(response.headers, cookie);
            cookie = session.cookie;
            const data = status === 204 ? null : await response.json();
            const errorShape = expected < 400 ||
                (typeof data?.message === 'string' && data.message.trim() && data.code != null);
            const ok = status === expected && errorShape && validate(data, session, response.headers);
            report(label, ok, status);
            return { status, data };
        } catch {
            report(label, false, status);
            return { status, data: null };
        }
    }

    const profile = names => user => user?.login === login &&
        user.firstName === names.firstName && user.lastName === names.lastName &&
        Array.isArray(user.roles) && user.roles.includes('USER') &&
        Object.keys(user).sort().join(',') === 'firstName,lastName,login,roles';
    const signedIn = names => (user, session) => session.issued && profile(names)(user);
    const logout = label => test(label, 'POST', '/account/logout', {}, 204, (_, s) => !s.cookie);

    async function forum() {
        const tag = login;
        const note = { title: 'First note', content: 'Demo entry', tags: [tag] };
        const { status, data } = await test('Публикация записи', 'POST', '/forum/post/' + login,
            note, 201, post => post?.id && post.author === login);
        if (status !== 201 || data?.author !== login || !data.id) return;
        const post = '/forum/post/' + encodeURIComponent(data.id);
        try {
            await test('Чтение записи', 'GET', post, null, 200, p => p.title === note.title);
            await test('Изменение записи', 'PATCH', post, { title: 'Updated note' }, 200,
                p => p.title === 'Updated note');
            await test('Комментарий', 'PATCH', post + '/comment/' + login, { message: 'Hello' }, 200,
                p => p.comments?.[0]?.message === 'Hello');
            await test('Лайк', 'PATCH', post + '/like', {}, 204);
            await test('Сохранение лайка и комментария', 'GET', post, null, 200,
                p => p.likes === 1 && p.comments?.length === 1);
            const firstSession = cookie;
            const secondLogin = login + 'b';
            cookie = '';
            const second = await test('Второй участник', 'POST', '/account/register',
                { ...signup, login: secondLogin, password: randomUUID() }, 201,
                (user, session) => user.login === secondLogin && session.issued);
            try {
                if (second.status === 201) {
                    await test('Приватность профиля', 'GET', account, null, 403);
                    await test('Изменение только собственного профиля', 'PATCH', account, edited, 403);
                    await test('Управление ролями доступно только администратору', 'PATCH', account + '/role/MODERATOR', {}, 403);
                    await test('Чужая запись доступна для чтения', 'GET', post, null, 200, p => p.author === login);
                    await test('Редактировать запись может только автор', 'PATCH', post, { title: 'Another title' }, 403);
                    await test('Обычный участник не может удалить чужую запись', 'DELETE', post, {}, 403);
                }
            } finally {
                if (second.status === 201) await test('Удаление второго участника', 'DELETE',
                    '/account/user/' + secondLogin, {}, 200, u => u.login === secondLogin);
                cookie = firstSession;
            }
            const now = Date.now();
            const from = new Date(now - 86400000).toISOString();
            const to = new Date(now + 86400000).toISOString();
            for (const [label, query] of [
                ['автор', 'author/' + login],
                ['тег', 'tags?values=' + tag],
                ['период', 'period?dateFrom=' + from + '&dateTo=' + to],
            ]) {
                await test('Поиск записей — ' + label, 'GET', '/forum/posts/' + query, null, 200,
                    posts => Array.isArray(posts) && posts.some(p => p.id === data.id));
            }
        } finally {
            await test('Удаление тестовой записи', 'DELETE', post, {}, 200, p => p.id === data.id);
        }
    }

    await test('CORS', 'OPTIONS', '/account/register', null, 204, (_, __, headers) => {
        const allowed = (headers.get('access-control-allow-headers') || '').toLowerCase().split(/\s*,\s*/);
        return headers.get('access-control-allow-origin') === site &&
            headers.get('access-control-allow-credentials') === 'true' &&
            allowed.includes('content-type') && allowed.includes('x-requested-with');
    });
    await test('Гость до входа', 'GET', '/account/me', null, 401);
    await test('Неизвестный маршрут', 'GET', '/account/missing', null, 404);
    await test('Пустое имя отклонено', 'POST', '/account/register', { ...signup, firstName: '' }, 400);
    await test('Логин с пробелом отклонён', 'POST', '/account/register',
        { ...signup, login: login + ' x' }, 400);
    await test('Короткий пароль отклонён', 'POST', '/account/register',
        { ...signup, password: password.slice(0, 8) }, 400);
    const created = await test('Регистрация и сессия', 'POST', '/account/register',
        signup, 201, signedIn(initial));

    if (created.status === 201) {
        try {
            await test('Профиль после регистрации', 'GET', '/account/me', null, 200, profile(initial));
            await logout('Выход после регистрации');
            await test('Сессия завершена', 'GET', '/account/me', null, 401);
            await test('Занятый логин отклонён', 'POST', '/account/register', signup, 409);
            await test('Вход', 'POST', '/account/login', { login, password }, 200, signedIn(initial));
            await test('Восстановление сессии после входа', 'GET', '/account/me', null, 200, profile(initial));
            await test('Пустое имя при редактировании отклонено', 'PATCH', account,
                { ...edited, firstName: '' }, 400);
            await test('После ошибки профиль не изменён', 'GET', account, null, 200, profile(initial));
            await test('Изменение профиля', 'PATCH', account, edited, 200, profile(edited));
            await test('Повторное чтение профиля', 'GET', account, null, 200, profile(edited));
            await test('Короткий новый пароль отклонён', 'PATCH', '/account/password',
                { oldPassword: password, newPassword: newPassword.slice(0, 8) }, 400);
            await test('Неверный текущий пароль отклонён', 'PATCH', '/account/password',
                { oldPassword: randomUUID(), newPassword }, 400);
            await test('Сессия сохранена после ошибки формы', 'GET', '/account/me', null, 200, profile(edited));
            const before = cookie;
            const changed = await test('Смена пароля и обновление сессии', 'PATCH', '/account/password',
                { oldPassword: password, newPassword }, 204, (_, s) => s.issued && s.cookie !== before);
            await test('Профиль после смены пароля', 'GET', '/account/me', null, 200, profile(edited));
            await logout('Выход после смены пароля');
            if (changed.status === 204) {
                await test('Прежний пароль больше не действует', 'POST', '/account/login',
                    { login, password }, 401);
            }
            await test('Повторный вход и сохранение имени', 'POST', '/account/login',
                { login, password: changed.status === 204 ? newPassword : password }, 200, signedIn(edited));
            await test('Сессия после повторного входа', 'GET', '/account/me', null, 200, profile(edited));
            await forum();
        } finally {
            await test('Удаление тестового аккаунта', 'DELETE', account, {}, 200, user => user.login === login);
        }
    }

    log('Итог API. Успешно ' + passed + ', ошибок ' + failed + '.');
    if (failed) throw new Error('API checks failed: ' + failed);
    return { passed, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await runChecks(fetch, process.env.QA_API_URL, process.env.QA_ORIGIN);
    } catch {
        console.error('Проверка не пройдена. Проверьте результаты и локальные QA_API_URL и QA_ORIGIN.');
        process.exitCode = 1;
    }
}
