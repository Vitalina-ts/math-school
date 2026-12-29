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
import { AdminCabinet } from './features/admin-leads/AdminCabinet'
import { AuthProvider } from './features/auth/AuthProvider'
import { RequireRole } from './features/auth/RequireRole'
import { CabinetLayout } from './features/cabinet/CabinetLayout'
import { cabinets } from './features/cabinet/cabinets'
import { SectionPage } from './features/cabinet/SectionPage'
import { TeacherCabinet } from './features/homework/TeacherCabinet'
import { LazyCalendar } from './features/lessons/LazyCalendar'
import { reportPageError, watchErrors } from './lib/errorReport'
import { AboutPage } from './pages/AboutPage'
import { AdminErrorsPage } from './pages/AdminErrorsPage'
import { AdminGroupsPage } from './pages/AdminGroupsPage'
import { AdminLeadsPage } from './pages/AdminLeadsPage'
import { AdminPaymentsPage } from './pages/AdminPaymentsPage'
import { AdminSitePage } from './pages/AdminSitePage'
import { AdminStudentPage } from './pages/AdminStudentPage'
import { AdminStudentsPage } from './pages/AdminStudentsPage'
import { AdminTeacherPage } from './pages/AdminTeacherPage'
import { AdminTeachersPage } from './pages/AdminTeachersPage'
import { CabinetHomePage } from './pages/CabinetHomePage'
import { ComponentsPage } from './pages/ComponentsPage'
import { ErrorBoundary, ErrorPage } from './pages/ErrorPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { HomePage } from './pages/HomePage'
import { LibraryPage } from './pages/LibraryPage'
import { LoginPage } from './pages/LoginPage'
import { NewPasswordPage } from './pages/NewPasswordPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { StudentResultsPage } from './pages/StudentResultsPage'
import {
  StudentHomeworkPage,
  StudentWorkPage,
} from './pages/StudentHomeworkPage'
import { StudentMaterialsPage } from './pages/StudentMaterialsPage'
import { StylesPage } from './pages/StylesPage'
import {
  TeacherHomeworkFormPage,
  TeacherHomeworkPage,
} from './pages/TeacherHomeworkPage'
import { TeacherReviewPage } from './pages/TeacherReviewPage'
import {
  AdminTeacherHoursPage,
  TeacherHoursPage,
} from './pages/WorkingHoursPage'
import './styles.css'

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
                <CabinetLayout cabinet={cabinet} />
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
              <Route path="library" element={<LibraryPage isAdmin />} />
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
            element={<NotificationsPage role={cabinet.role} />}
          />
          {cabinet.role !== 'admin' && (
            <Route index element={<CabinetHomePage role={cabinet.role} />} />
          )}
          {cabinet.role === 'teacher' && (
            <>
              <Route path="library" element={<LibraryPage />} />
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
