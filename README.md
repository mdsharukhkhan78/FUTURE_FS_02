# Folio | Client lead management

Md Sharukh Khan · Future Interns · Full Stack Web Development · Task 2

A public enquiry form creates leads. An administrator can search leads, review notes, schedule follow-ups, change the stage and delete records.

## Quick preview

Open index.html in a browser or publish the repository root on GitHub Pages. This is a separate demonstration with fictional leads in localStorage. Use fictional details. Browser data does not sync to the server.

## Full app on Windows

Install Node.js 24 and open PowerShell inside this directory. Run these lines in the same window.

    npm.cmd ci
    node test.js
    $env:ADMIN_KEY = [guid]::NewGuid().ToString()
    Write-Output $env:ADMIN_KEY
    npm.cmd start

Visit http://localhost:3000/ and use the generated key privately. Keep it out of recordings. Click New enquiry, submit a fictional contact, open the row, change New to Contacted, set a date and save notes. Refresh and sign in again to check persistence. Stop the server with Ctrl+C.

## Storage and hosting

By default the server creates leads.sqlite locally. To use MongoDB, set MONGODB_URI to a valid MongoDB connection string before starting. The app selects the folio database and leads collection. Grant the app database user access to that database and allow your server network. Changing storage does not migrate old entries.

For an online backend, connect this repository to a Node web service with Node 24, build command npm ci and start command npm start. Set ADMIN_KEY to a unique random secret of at least 16 characters and MONGODB_URI to your hosted database connection string. Use HTTPS and serve at the domain root. The host supplies PORT. Use MongoDB for persistence on temporary filesystems. Never commit secrets, local data files or node_modules.

## Connect Task 1

Set PORTFOLIO_ORIGIN on the server to https://YOUR-USERNAME.github.io without a path or trailing slash. Set the portfolio endpoint to https://YOUR-CRM-HOST/api/leads. To notify by email, configure SMTP_URL with your mail provider's SMTP connection URL, MAIL_FROM with a verified sender and MAIL_TO with your inbox on the server. Restart and send a test. Saving a lead succeeds independently of email delivery. Check logs if notification fails.

## API

- POST /api/leads accepts name, email, message and source. Public submissions start at New.
- GET /api/leads lists records. PATCH /api/leads/:id accepts status, notes and due. DELETE /api/leads/:id removes the selected record. These operations require a Bearer admin key.
- GET /api/health reports the storage type. The UI checks it at the root URL.

This single-admin project uses input checks, request limits and a key held in page memory. Use sample data for public demonstrations. The automated test exercises a temporary SQLite database and never uses a configured MongoDB account.
