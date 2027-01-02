import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Route,
  RouterProvider,
} from 'react-router'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/ui/Toast'
import type { Role } from './features/auth/authContext'
import { AuthProvider } from './features/auth/AuthProvider'
import { RequireRole } from './features/auth/RequireRole'
import { cabinets } from './features/cabinet/cabinets'
import { SectionPage } from './features/cabinet/SectionPage'
import { LazyCalendar } from './features/lessons/LazyCalendar'
import { reportPageError, watchErrors } from './lib/errorReport'
import { lazyPage } from './lib/lazyPage'
import { AboutPage } from './pages/AboutPage'
import { ComponentsPage } from './pages/ComponentsPage'
import { ErrorBoundary, ErrorPage } from './pages/ErrorPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NewPasswordPage } from './pages/NewPasswordPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { StylesPage } from './pages/StylesPage'
import './styles.css'

// Гра теж окремо: учень за посиланням не чекає на решту сайту, а сайт — на гру.
const DemoGamePage = lazyPage(
  async () => (await import('./pages/DemoGamePage')).DemoGamePage,
)

const PlayPage = lazyPage(
  async () => (await import('./pages/PlayPage')).PlayPage,
)

// Код кабінету завантажується лише після входу, одним файлом на роль:
// відвідувачеві сайту він не потрібен, а переходи в кабінеті не чекають мережі.
const adminPages = () => import('./pages/adminPages')
const teacherPages = () => import('./pages/teacherPages')
const studentPages = () => import('./pages/studentPages')

const AdminCabinet = lazyPage(async () => (await adminPages()).AdminCabinet)
const AdminErrorsPage = lazyPage(
  async () => (await adminPages()).AdminErrorsPage,
)
const AdminGroupsPage = lazyPage(
  async () => (await adminPages()).AdminGroupsPage,
)
const AdminLeadsPage = lazyPage(async () => (await adminPages()).AdminLeadsPage)
const AdminPaymentsPage = lazyPage(
  async () => (await adminPages()).AdminPaymentsPage,
)
const AdminSitePage = lazyPage(async () => (await adminPages()).AdminSitePage)
const AdminStudentPage = lazyPage(
  async () => (await adminPages()).AdminStudentPage,
)
const AdminStudentsPage = lazyPage(
  async () => (await adminPages()).AdminStudentsPage,
)
const AdminTeacherPage = lazyPage(
  async () => (await adminPages()).AdminTeacherPage,
)
const AdminTeachersPage = lazyPage(
  async () => (await adminPages()).AdminTeachersPage,
)
const AdminTeacherHoursPage = lazyPage(
  async () => (await adminPages()).AdminTeacherHoursPage,
)
const AdminLibraryPage = lazyPage(async () => (await adminPages()).LibraryPage)

const TeacherCabinet = lazyPage(
  async () => (await teacherPages()).TeacherCabinet,
)
const TeacherGameFormPage = lazyPage(
  async () => (await teacherPages()).TeacherGameFormPage,
)
const TeacherGamesPage = lazyPage(
  async () => (await teacherPages()).TeacherGamesPage,
)
const TeacherResourcesPage = lazyPage(
  async () => (await teacherPages()).TeacherResourcesPage,
)
const TeacherHomeworkFormPage = lazyPage(
  async () => (await teacherPages()).TeacherHomeworkFormPage,
)
const TeacherHomeworkPage = lazyPage(
  async () => (await teacherPages()).TeacherHomeworkPage,
)
const TeacherHoursPage = lazyPage(
  async () => (await teacherPages()).TeacherHoursPage,
)
const TeacherReviewPage = lazyPage(
  async () => (await teacherPages()).TeacherReviewPage,
)
const TeacherLibraryPage = lazyPage(
  async () => (await teacherPages()).LibraryPage,
)

const StudentCabinet = lazyPage(
  async () => (await studentPages()).CabinetLayout,
)
const StudentHomeworkPage = lazyPage(
  async () => (await studentPages()).StudentHomeworkPage,
)
const StudentMaterialsPage = lazyPage(
  async () => (await studentPages()).StudentMaterialsPage,
)
const StudentResultsPage = lazyPage(
  async () => (await studentPages()).StudentResultsPage,
)
const StudentWorkPage = lazyPage(
  async () => (await studentPages()).StudentWorkPage,
)

// Спільні сторінки кожна роль бере зі свого файла.
const notificationsPages = {
  admin: lazyPage(async () => (await adminPages()).NotificationsPage),
  teacher: lazyPage(async () => (await teacherPages()).NotificationsPage),
  student: lazyPage(async () => (await studentPages()).NotificationsPage),
}
const homePages = {
  teacher: lazyPage(async () => (await teacherPages()).CabinetHomePage),
  student: lazyPage(async () => (await studentPages()).CabinetHomePage),
}

function CabinetNotifications({ role }: { role: Role }) {
  const Page = notificationsPages[role]
  return <Page role={role} />
}

function CabinetHome({ role }: { role: 'student' | 'teacher' }) {
  const Page = homePages[role]
  return <Page role={role} />
}

const root = document.getElementById('root')

if (!root) {
  throw new Error('Missing application root')
}

watchErrors()

// Data router потрібен, щоб попередити про незбережене перед переходом.
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<ErrorPage />}>
      <Route index element={<HomePage />} />
      <Route element={<Layout />}>
        <Route path="about" element={<AboutPage />} />
        <Route path="components" element={<ComponentsPage />} />
        <Route path="styles" element={<StylesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="play/demo" element={<DemoGamePage />} />
      <Route path="play/:code" element={<PlayPage />} />
      <Route path="privacy" element={<PrivacyPage />} />
      <Route path="login" element={<LoginPage />} />
      <Route path="forgot-password" element={<ForgotPasswordPage />} />
      <Route path="new-password" element={<NewPasswordPage />} />
      {cabinets.map((cabinet) => (
        <Route
          key={cabinet.path}
          path={cabinet.path}
          element={
            <RequireRole role={cabinet.role}>
              {cabinet.role === 'admin' ? (
                <AdminCabinet cabinet={cabinet} />
              ) : cabinet.role === 'teacher' ? (
                <TeacherCabinet cabinet={cabinet} />
              ) : (
                <StudentCabinet cabinet={cabinet} />
              )}
            </RequireRole>
          }
        >
          {cabinet.role === 'admin' && (
            <>
              <Route path="leads/:leadId?" element={<AdminLeadsPage />} />
              <Route path="groups/:groupId?" element={<AdminGroupsPage />} />
              <Route path="students" element={<AdminStudentsPage />} />
              <Route
                path="students/:studentId"
                element={<AdminStudentPage />}
              />
              <Route path="teachers" element={<AdminTeachersPage />} />
              <Route path="library" element={<AdminLibraryPage isAdmin />} />
              <Route path="payments" element={<AdminPaymentsPage />} />
              <Route path="site" element={<AdminSitePage />} />
              <Route path="errors" element={<AdminErrorsPage />} />
              <Route
                path="teachers/:teacherId"
                element={<AdminTeacherPage />}
              />
              <Route
                path="teachers/:teacherId/hours"
                element={<AdminTeacherHoursPage />}
              />
            </>
          )}
          <Route
            path="calendar"
            element={<LazyCalendar role={cabinet.role} />}
          />
          <Route
            path="notifications"
            element={<CabinetNotifications role={cabinet.role} />}
          />
          {cabinet.role !== 'admin' && (
            <Route index element={<CabinetHome role={cabinet.role} />} />
          )}
          {cabinet.role === 'teacher' && (
            <>
              <Route path="library" element={<TeacherLibraryPage />} />
              <Route path="games" element={<TeacherGamesPage />} />
              <Route path="resources" element={<TeacherResourcesPage />} />
              <Route path="games/new" element={<TeacherGameFormPage />} />
              <Route
                path="games/:gameId/edit"
                element={<TeacherGameFormPage />}
              />
              <Route path="hours" element={<TeacherHoursPage />} />
              <Route path="homework" element={<TeacherHomeworkPage />} />
              <Route path="homework/:workId" element={<TeacherReviewPage />} />
              <Route
                path="homework/new"
                element={<TeacherHomeworkFormPage />}
              />
              <Route
                path="homework/:assignmentId/edit"
                element={<TeacherHomeworkFormPage />}
              />
            </>
          )}
          {cabinet.role === 'student' && (
            <>
              <Route path="homework" element={<StudentHomeworkPage />} />
              <Route path="homework/:workId" element={<StudentWorkPage />} />
              <Route path="materials" element={<StudentMaterialsPage />} />
              <Route path="results" element={<StudentResultsPage />} />
            </>
          )}
          {cabinet.sections
            .filter(({ path }) => path !== 'homework' && path !== 'results')
            .map(({ path, label }) =>
              path ? (
                <Route
                  key={path}
                  path={path}
                  element={<SectionPage title={label} />}
                />
              ) : (
                <Route
                  key="index"
                  index
                  element={<SectionPage title={label} />}
                />
              ),
            )}
          {cabinet.sections[0].path && (
            // replace: інакше «Назад» повертав би на це саме перенаправлення.
            <Route
              index
              element={<Navigate to={cabinet.sections[0].path} replace />}
            />
          )}
          <Route path="*" element={<NotFoundPage homePath={cabinet.path} />} />
        </Route>
      ))}
    </Route>,
  ),
)

createRoot(root, {
  // Те, що показало людині ErrorPage.
  onCaughtError(error) {
    console.error(error)
    reportPageError(error)
  },
}).render(
  <StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  </StrictMode>,
)
