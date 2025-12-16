Quick setup for AI Notes backend

1. Open a new terminal tab (do not use the Angular terminal).

2. Create the folder and install dependencies (if you didn't let me create the folder):

```bash
cd ~/Desktop/ai-notes-backend
npm install
```

3. Create your `.env` file from the example and add your OpenAI key:

```bash
cp .env.example .env
# then open .env and set OPENAI_KEY
```

4. Start the backend:

```bash
npm start
```

5. Test in browser: open `http://localhost:5000` — you should see "AI Backend is running".

Notes:
- The server uses the `openai` package. If the package's API changes in the future, update `server.js` accordingly.
- Keep your API key secret; do not commit `.env` to source control.
