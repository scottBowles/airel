import { env } from '$env/dynamic/public';
import type { Cookies } from '@sveltejs/kit';

const GRAPHQL_ENDPOINT = env.PUBLIC_GRAPHQL_ENDPOINT;

interface GoogleLoginResponse {
	data: {
		googleLogin: {
			success: boolean;
			errors: unknown;
			token: {
				token: string;
				payload: {
					exp: number;
					username: string;
				};
			};
			refreshToken: {
				token: string;
				expiresAt: string;
			};
			user: {
				id: string;
				username: string;
				email: string;
			};
		};
	};
}

interface RefreshTokenResponse {
	data: {
		refreshToken: {
			success: boolean;
			token: {
				token: string;
			};
			refreshToken: {
				token: string;
			};
		};
	};
}

export async function verifyGoogleLogin(googleToken: string) {
	const query = `
        mutation googleLogin($googleToken: String!) {
            googleLogin(googleToken: $googleToken) {
                success
                errors
                token {
                    token
                    payload {
                        exp
                        username
                    }
                }
                refreshToken {
                    token
                    expiresAt
                }
                user {
                    id
                    username
                    email
                }
            }
        }
    `;

	const response = await fetch(GRAPHQL_ENDPOINT, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			query,
			variables: { googleToken }
		})
	});

	const json = (await response.json()) as GoogleLoginResponse;
	return json?.data?.googleLogin;
}

export async function refreshAuthToken(refreshToken: string) {
	const query = `
        mutation refreshToken($refreshToken: String!) {
            refreshToken(input: { refreshToken: $refreshToken }) {
                success
                token {
                    token
                }
                refreshToken {
                    token
                }
            }
        }
    `;

	const response = await fetch(GRAPHQL_ENDPOINT, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			query,
			variables: { refreshToken }
		})
	});

	const json = (await response.json()) as RefreshTokenResponse;
	return json?.data?.refreshToken;
}

export function setAuthCookies(cookies: Cookies, accessToken: string, refreshToken: string) {
	cookies.set('access_token', accessToken, {
		path: '/',
		httpOnly: true,
		sameSite: 'strict',
		secure: process.env.NODE_ENV === 'production',
		maxAge: 60 * 5 // 5 minutes (matches JWT lifetime)
	});

	// Refresh token - longer life
	cookies.set('refresh_token', refreshToken, {
		path: '/',
		httpOnly: true,
		sameSite: 'strict',
		secure: process.env.NODE_ENV === 'production',
		maxAge: 60 * 60 * 24 * 7 // 7 days
	});
}

export function clearAuthCookies(cookies: Cookies) {
	cookies.delete('access_token', { path: '/' });
	cookies.delete('refresh_token', { path: '/' });
}
