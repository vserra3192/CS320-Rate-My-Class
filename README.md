# CS320 - Rate My Class

A full-stack web application that allows students to rate and review their classes. Built as a group project for CS320.

## Tech Stack

**Frontend:** React, TypeScript, Next.js

**Backend:** Python, Django, Django REST Framework

**Database:** PostgreSQL (Supabase)

**Authentication:** Supabase Auth

**Tools:** Docker, Docker Compose, Git

**Testing:** Playwright, Django's built-in test framework

## Project Structure

```text
CS320-Rate-My-Class/
├── frontend/
│   ├── app/
│   │   ├── components/       # Shared UI components
│   │   ├── ratings/
│   │   │   ├── professor/
│   │   │   │   └── page.tsx  # Professor view
│   │   │   └── page.tsx      # Student ratings view
│   │   ├── page.tsx          # Class search page
│   │   ├── layout.tsx        # Shared page layout
│   │   └── globals.css       # Global styles
│   ├── public/               # Static images and icons
│   ├── tests/                # Playwright browser tests
│   ├── playwright.config.ts
│   ├── package.json          # Frontend dependencies and scripts
│   ├── .env.local            # Create locally; ignored by Git
│   └── Dockerfile
├── backend/
│   ├── api/
│   │   ├── migrations/       # Database schema migrations
│   │   ├── models.py         # Database models
│   │   ├── views.py          # API request handlers
│   │   └── tests.py          # Backend tests
│   ├── config/
│   │   ├── settings.py       # Django configuration
│   │   └── urls.py           # URL routing
│   ├── manage.py             # Django management commands
│   ├── Dockerfile
│   └── requirements.txt
├── docker-compose.yml        # Frontend and backend services
├── .env                      # Create locally; ignored by Git
├── .gitignore
└── README.md
```

## Prerequisites

Install the following before setting up the application:

- [Git](https://git-scm.com/downloads)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Node.js 22](https://nodejs.org/) 

You must also obtain these values through the project's Supabase:

- PostgreSQL session pooler connection string with the database password
- Supabase project URL
- Supabase publishable API key



Open Docker Desktop and make sure the Docker engine is running. You can verify your installation with:

```bash
git --version
docker --version
docker compose version
docker info
```


## Getting Started

### 1. Clone the Repository

Open a terminal and run the following commands to clone the `main` branch, which contains the team's integrated application code:

```bash
git clone  https://github.com/vserra3192/CS320-Rate-My-Class.git
cd CS320-Rate-My-Class
```

### 2. Set Up Environment Variables


#### Backend Configuration

Create a file named `.env` in the root folder and add the following environment variables:

```dotenv
DATABASE_URL=your_database_connection_string
DJANGO_SECRET_KEY=your_django_secret_key
```

A `.env.example` file is provided for reference. Both values should be kept private and should not be committed to the repository.

In the Supabase dashboard, open **Connect**, select **Session pooler** and copy the URI. Replace the password placeholder with the URL-encoded database password.

#### Frontend Configuration

Create `frontend/.env.local` with all three values below. The example file only includes the API URL. Use the same Supabase project as the backend. Copy the project URL from **Connect** and the publishable key from **Settings → API Keys**. Use only the publishable key in the frontend.

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```


### 3. Run the Application

In the root directory run:

```bash
docker compose up --build
```

Leave both containers running. Open these URLs to check the application. If you change the environment files, stop the services and run the build command again.

- Frontend: http://localhost:3000
- Backend health check: http://localhost:8000/api/health/
- Backend course API: http://localhost:8000/api/v1/courses/


### 4. Stop the Application


```bash
docker compose down
```


## Development

Frontend code is located in `frontend/`.

Backend code is located in `backend/`.

**Docker Compose** manages both services.

**PostgreSQL** is used to store application data.


## Testing

Complete the Getting Started instructions and leave both Docker services running before executing the tests. Open a second terminal in the main project folder.

### Backend Tests (Django)

Run the following command from the main project directory:

```bash
docker compose exec backend python manage.py test
```

This runs Django's automated tests, including the health endpoint test in `backend/api/tests.py`. The health test checks that `/api/health/` returns HTTP 200 and the expected JSON response. 

Django prints the number of tests run and reports `OK` if all tests pass. To run just the API test module:

```bash
docker compose exec backend python manage.py test api.tests
```

### Frontend Tests (Playwright)

The frontend tests are located in `frontend/tests/` and use Chromium through Playwright. Run them on your host machine (rather than inside the frontend container) so the browser can access both published localhost ports.

Make sure Node.js 22 is installed. Verify that Node.js and npm are available:

```bash
node --version
npm --version
```

In the second terminal, enter the frontend folder and install the dependencies and Playwright's Chromium browser:

```bash
cd frontend
npm ci
npx playwright install chromium
```


With the application still running at `http://localhost:3000`, execute:

```bash
npx playwright test
```

The sample tests in `example.spec.ts` also require internet access to playwright.dev. Playwright is configured to reuse the running frontend server during local testing. The results will be printed in the terminal. To open the interactive test UI or run a single test file:

```bash
npx playwright test --ui
npx playwright test tests/navigation.spec.ts
npx playwright test tests/auth.spec.ts
```


To return to the main project directory after testing:

```bash
cd ..
```

### Manual Testing

The following checks can be performed in a browser while the application is running:

1. Open http://localhost:8000/api/health/ and verify the health response.
2. Open http://localhost:8000/api/v1/courses/ and verify that course records are returned from Supabase.
3. Open http://localhost:3000 and verify that the homepage loads and displays course data.
4. Search for a class and select **View class ratings**. Verify that its ratings page opens.
5. Switch between the student and professor views and verify that navigation works.
6. Open the sign-in and account creation pages. Verify that sign-in and sign-out work.
7. Open and close the rating and comment forms. 

