"use strict";

import { getLoans } from "../api.js";

try {
    console.log(await getLoans());
} catch {}
