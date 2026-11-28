# app

The mobile app goes here. It is not scaffolded yet.

It calls the API in `../backend` at `/api/v1`. Sign in with `client: "mobile"`. The refresh token is then returned in the response body, so store it in the iOS Keychain or Android Keystore (for example with `expo-secure-store`).
