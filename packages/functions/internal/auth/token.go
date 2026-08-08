package auth

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"
)

type TokenPayload struct {
	Email     string `json:"email"`
	CompanyID string `json:"companyId"`
	Exp       int64  `json:"exp"`
}

// ParseToken verifies the HMAC signature and expiry, returning the payload.
func ParseToken(token, secret string) (*TokenPayload, bool) {
	parts := strings.SplitN(token, ".", 2)
	if len(parts) != 2 {
		return nil, false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(parts[0]))
	expectedSig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(parts[1]), []byte(expectedSig)) {
		return nil, false
	}
	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, false
	}
	var p TokenPayload
	if err := json.Unmarshal(payloadBytes, &p); err != nil {
		return nil, false
	}
	if time.Now().Unix() >= p.Exp {
		return nil, false
	}
	return &p, true
}

// BearerToken extracts the token value from an "Authorization: Bearer <token>" header.
func BearerToken(header string) string {
	if strings.HasPrefix(header, "Bearer ") {
		return strings.TrimPrefix(header, "Bearer ")
	}
	return ""
}
