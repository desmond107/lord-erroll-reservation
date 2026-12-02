/** Runs the scheduled job once from the command line (same work as POST /api/cron/tick). */
import { runTick } from "../src/lib/tick";

runTick().then((r) => { console.log(new Date().toISOString(), JSON.stringify(r)); process.exit(0); }).catch((e) => { console.error(e); process.exit(1); });
