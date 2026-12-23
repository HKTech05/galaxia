import { NextRequest, NextResponse } from "next/server";

function resolveCanonicalRedirectUrl(request: NextRequest, callbackPath: string): URL {
    const reqUrl = new URL(request.url);
    // Keep canonical Vercel domain (www.galaxiaresorts.com) so 303 lands with zero 307 hops and preserves storage
    if (reqUrl.hostname === "galaxiaresorts.com") {
        reqUrl.hostname = "www.galaxiaresorts.com";
    }
    return new URL(callbackPath, reqUrl.origin);
}

/**
 * Shared handler for HDFC SmartGateway HTTP POST form return URLs.
 * Parses form-urlencoded / multipart / JSON payloads and issues a 303 GET redirect
 * to the corresponding frontend callback page.
 */
export async function handleHdfcPostReturn(request: NextRequest, callbackPath: string): Promise<NextResponse> {
    try {
        let params = new URLSearchParams();
        const contentType = request.headers.get("content-type") || "";

        if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            formData.forEach((value, key) => {
                params.set(key, String(value));
            });
        } else if (contentType.includes("application/json")) {
            const body = await request.json();
            Object.entries(body || {}).forEach(([key, value]) => {
                params.set(key, String(value));
            });
        } else {
            try {
                const formData = await request.formData();
                formData.forEach((value, key) => {
                    params.set(key, String(value));
                });
            } catch {
                const text = await request.text();
                params = new URLSearchParams(text);
            }
        }

        const redirectUrl = resolveCanonicalRedirectUrl(request, callbackPath);
        redirectUrl.search = params.toString();
        return NextResponse.redirect(redirectUrl, 303);
    } catch (error) {
        console.error(`[HDFC Return Route:${callbackPath}] POST parse error:`, error);
        const redirectUrl = resolveCanonicalRedirectUrl(request, callbackPath);
        redirectUrl.searchParams.set("error", "Failed to parse HDFC payment response");
        return NextResponse.redirect(redirectUrl, 303);
    }
}

/** Fallback GET handler if browser/gateway hits return_url via GET instead of POST. */
export function handleHdfcGetReturn(request: NextRequest, callbackPath: string): NextResponse {
    const redirectUrl = resolveCanonicalRedirectUrl(request, callbackPath);
    redirectUrl.search = request.nextUrl.search;
    return NextResponse.redirect(redirectUrl, 303);
}
