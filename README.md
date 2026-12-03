# AshieldER

AshieldER is an email and message forensics workstation. The React workstation uses FastAPI for authentication, investigation, evidence and reporting. Email analysis saves a case. Manually submitted SMS, WhatsApp and X messages are scanned locally without creating cases.

Use [the deployment and operations guide](backend/README.md) for installation, PostgreSQL migrations and verification.

## Local workstation

From the workspace root, run this in PowerShell.

```powershell
.\demo.ps1
```

The command starts the API and workstation on loopback, checks API health and readiness, then prints the sign-in URL. It uses the existing `backend/.venv`, bundled models and frontend `node_modules`. Press **Ctrl+C** to stop both services.

Open [AshieldER sign-in](http://127.0.0.1:3000/login), sign in or choose **Create account**, then select **Analyze message**.

1. In the **Email** tab, choose `backend/demo/demo_suspicious.eml` and click **Scan email**. Show the backend verdict and the failed SPF, DKIM, and DMARC checks. The rehearsal returned **Malicious** even though the investigation ended before all checks could complete. Repeat with `demo_routine.eml`, which returned **Benign**.
2. In the **Message** tab, select **SMS**, load the scam example, and scan it. Show the warning, signals, and recommended action. Use the routine example as a comparison. The **WhatsApp** and **X DM** selections work the same way.
3. To rehearse optional case explanations, set `GROQ_API_KEY` in `backend/.env` before launching. Scan the synthetic email, choose **View case**, and open **AI Analysis**. Include this part in the presentation only after a successful live rehearsal.

The email upload uses the local API. SMS, WhatsApp and X accept pasted text or examples. Warnings appear inside the workstation.

AshieldER's investigation workflow uses [FastAPI](https://github.com/fastapi/fastapi), [React](https://github.com/facebook/react), and [ONNX Runtime](https://github.com/microsoft/onnxruntime). Optional case explanations use [GroqCloud's hosted GPT-OSS 120B model](https://console.groq.com/docs/models).

## Connect Gmail

1. In Google Cloud, enable Gmail API and create a **Web application** OAuth client. For local use, register `http://127.0.0.1:8000/api/v1/integrations/gmail/oauth/callback` as an authorized redirect URI. While the OAuth app is in **Testing**, add each Google account that will connect as a test user.
2. In `backend/.env`, configure `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REDIRECT_URI` and `GMAIL_TOKEN_KEY`. Keep `GMAIL_FRONTEND_URL=http://127.0.0.1:3000` for the local launcher. Reuse your existing Fernet key to preserve saved connections. For a new installation, generate one with `.\backend\.venv\Scripts\python.exe -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.
3. Start or restart `.\demo.ps1`. Open [AshieldER sign-in](http://127.0.0.1:3000/login), sign in and choose **Gmail inbox → Connect Gmail**. Select your mailbox on Google's consent screen. Your AshieldER sign-in email and Gmail address can differ.
4. Each AshieldER account can connect one Gmail mailbox. Each mailbox belongs to one AshieldER account. To switch, disconnect the current mailbox first. This removes its locally stored inbox records and alerts and attempts to revoke Google's grant.

The integration requests read-only Gmail access. In the Gmail inbox, choose **Investigate** to save a forensic case, even if the message already has an automated verdict. The case appears in **Case Inbox** after saving. Open it to review the evidence, mail relay IPs and available locations, or download its PDF report. Background scans save inbox metadata, scan summaries and alerts. Manually saved cases retain structured evidence and the SHA-256 of the Gmail message. The original email stays in Gmail. Disconnecting a mailbox clears its synced inbox without deleting saved cases.

Gmail cases check the local GeoIP database first. When locations are missing, the case owner can choose **Share relay IPs and locate** in the **Mail relay trace**. AshieldER sends up to four public sending relay IPs to its configured geolocation services and saves the returned estimates for the case map and report. This works on previously saved cases. Each account can opt in to Groq verdicts for background scans. Groq receives standardized indicator labels and a local risk rating.

For public access, publish the External OAuth app and complete Google's restricted-scope verification and any required assessment. Configure an exact HTTPS redirect URI. Keep the frontend and callback API on the same site so the browser can complete the OAuth flow. With loopback, use the same hostname on both URLs, such as `127.0.0.1`. [Google Gmail scopes and verification](https://developers.google.com/workspace/gmail/api/auth/scopes)

## Local accounts

Open [AshieldER sign-in](http://127.0.0.1:3000/login) and choose **Create account**. Each public signup uses a separate workspace. The server validates email addresses and rejects duplicates.

New local installations keep SQLite and bcrypt account hashes under `backend/data`. The launcher reuses existing data from the older launcher when present, choosing the Gmail data first if multiple profiles exist. `AUTH_ACCOUNTS_FILE` can set the JSON location. If there is no configured signing key, the server generates one beside the account file and reuses it across restarts.
