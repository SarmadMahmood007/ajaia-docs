import { publicRoute } from "@/lib/api";
import { endSession } from "@/lib/session";

export const POST = publicRoute(() => endSession());
