import { onRequestPost as __api_alt_link_ts_onRequestPost } from "/tmp/mirror/functions/api/alt/link.ts"
import { onRequestPost as __api_alt_send_ts_onRequestPost } from "/tmp/mirror/functions/api/alt/send.ts"
import { onRequestGet as __api_ms_callback_ts_onRequestGet } from "/tmp/mirror/functions/api/ms/callback.ts"
import { onRequestGet as __api_ms_start_ts_onRequestGet } from "/tmp/mirror/functions/api/ms/start.ts"
import { onRequestPost as __api_otp_signin_ts_onRequestPost } from "/tmp/mirror/functions/api/otp/signin.ts"
import { onRequestOptions as __api_tg_link_ts_onRequestOptions } from "/tmp/mirror/functions/api/tg/link.ts"
import { onRequestPost as __api_tg_link_ts_onRequestPost } from "/tmp/mirror/functions/api/tg/link.ts"
import { onRequestOptions as __api_tg_linked_ts_onRequestOptions } from "/tmp/mirror/functions/api/tg/linked.ts"
import { onRequestPost as __api_tg_linked_ts_onRequestPost } from "/tmp/mirror/functions/api/tg/linked.ts"
import { onRequestPost as __api_tg_session_ts_onRequestPost } from "/tmp/mirror/functions/api/tg/session.ts"
import { onRequestOptions as __api_tg_start_ts_onRequestOptions } from "/tmp/mirror/functions/api/tg/start.ts"
import { onRequestPost as __api_tg_start_ts_onRequestPost } from "/tmp/mirror/functions/api/tg/start.ts"
import { onRequestGet as __api_tg_status_ts_onRequestGet } from "/tmp/mirror/functions/api/tg/status.ts"
import { onRequestPost as __api_tg_verify_ts_onRequestPost } from "/tmp/mirror/functions/api/tg/verify.ts"
import { onRequestGet as __api_tg_webhook_ts_onRequestGet } from "/tmp/mirror/functions/api/tg/webhook.ts"
import { onRequestPost as __api_tg_webhook_ts_onRequestPost } from "/tmp/mirror/functions/api/tg/webhook.ts"
import { onRequest as __tools_json_ts_onRequest } from "/tmp/mirror/functions/tools.json.ts"

export const routes = [
    {
      routePath: "/api/alt/link",
      mountPath: "/api/alt",
      method: "POST",
      middlewares: [],
      modules: [__api_alt_link_ts_onRequestPost],
    },
  {
      routePath: "/api/alt/send",
      mountPath: "/api/alt",
      method: "POST",
      middlewares: [],
      modules: [__api_alt_send_ts_onRequestPost],
    },
  {
      routePath: "/api/ms/callback",
      mountPath: "/api/ms",
      method: "GET",
      middlewares: [],
      modules: [__api_ms_callback_ts_onRequestGet],
    },
  {
      routePath: "/api/ms/start",
      mountPath: "/api/ms",
      method: "GET",
      middlewares: [],
      modules: [__api_ms_start_ts_onRequestGet],
    },
  {
      routePath: "/api/otp/signin",
      mountPath: "/api/otp",
      method: "POST",
      middlewares: [],
      modules: [__api_otp_signin_ts_onRequestPost],
    },
  {
      routePath: "/api/tg/link",
      mountPath: "/api/tg",
      method: "OPTIONS",
      middlewares: [],
      modules: [__api_tg_link_ts_onRequestOptions],
    },
  {
      routePath: "/api/tg/link",
      mountPath: "/api/tg",
      method: "POST",
      middlewares: [],
      modules: [__api_tg_link_ts_onRequestPost],
    },
  {
      routePath: "/api/tg/linked",
      mountPath: "/api/tg",
      method: "OPTIONS",
      middlewares: [],
      modules: [__api_tg_linked_ts_onRequestOptions],
    },
  {
      routePath: "/api/tg/linked",
      mountPath: "/api/tg",
      method: "POST",
      middlewares: [],
      modules: [__api_tg_linked_ts_onRequestPost],
    },
  {
      routePath: "/api/tg/session",
      mountPath: "/api/tg",
      method: "POST",
      middlewares: [],
      modules: [__api_tg_session_ts_onRequestPost],
    },
  {
      routePath: "/api/tg/start",
      mountPath: "/api/tg",
      method: "OPTIONS",
      middlewares: [],
      modules: [__api_tg_start_ts_onRequestOptions],
    },
  {
      routePath: "/api/tg/start",
      mountPath: "/api/tg",
      method: "POST",
      middlewares: [],
      modules: [__api_tg_start_ts_onRequestPost],
    },
  {
      routePath: "/api/tg/status",
      mountPath: "/api/tg",
      method: "GET",
      middlewares: [],
      modules: [__api_tg_status_ts_onRequestGet],
    },
  {
      routePath: "/api/tg/verify",
      mountPath: "/api/tg",
      method: "POST",
      middlewares: [],
      modules: [__api_tg_verify_ts_onRequestPost],
    },
  {
      routePath: "/api/tg/webhook",
      mountPath: "/api/tg",
      method: "GET",
      middlewares: [],
      modules: [__api_tg_webhook_ts_onRequestGet],
    },
  {
      routePath: "/api/tg/webhook",
      mountPath: "/api/tg",
      method: "POST",
      middlewares: [],
      modules: [__api_tg_webhook_ts_onRequestPost],
    },
  {
      routePath: "/tools.json",
      mountPath: "/",
      method: "",
      middlewares: [],
      modules: [__tools_json_ts_onRequest],
    },
  ]