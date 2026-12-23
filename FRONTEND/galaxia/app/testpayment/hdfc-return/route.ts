import { NextRequest } from "next/server";
import { handleHdfcGetReturn, handleHdfcPostReturn } from "@/lib/hdfcReturn";

export async function POST(request: NextRequest) {
    return handleHdfcPostReturn(request, "/testpayment/callback");
}

export async function GET(request: NextRequest) {
    return handleHdfcGetReturn(request, "/testpayment/callback");
}
