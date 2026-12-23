import { NextRequest } from "next/server";
import { handleHdfcGetReturn, handleHdfcPostReturn } from "@/lib/hdfcReturn";

export async function POST(request: NextRequest) {
    return handleHdfcPostReturn(request, "/staycation/payment-callback");
}

export async function GET(request: NextRequest) {
    return handleHdfcGetReturn(request, "/staycation/payment-callback");
}
