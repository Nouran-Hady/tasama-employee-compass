
# Role-Based Access Control Implementation Plan

## Overview
Implement a tiered access system where:
- **Admin**: Full access + can add/manage HR Manager accounts
- **HR Manager**: Can view/edit all employee profiles via the dashboard
- **Employee**: Can only view and edit their own profile

## Current State Analysis
- The `user_roles` table exists with `admin`, `hr_manager`, and `employee` roles
- RLS policies already use `has_role()` function for access control
- No frontend route protection exists - all routes are accessible to anyone
- The `useAuth` hook already fetches user roles
- Database trigger auto-assigns `employee` role on signup

---

## Implementation Tasks

### 1. Create Protected Route Component
A reusable wrapper component that checks authentication and role requirements before rendering protected pages.

**File**: `src/components/ProtectedRoute.tsx`

**Logic**:
- Check if user is authenticated (redirect to `/auth` if not)
- Check if user has required role(s) (redirect to unauthorized page or home if not)
- Show loading state while checking auth

---

### 2. Update App.tsx with Protected Routes

Wrap sensitive routes with the `ProtectedRoute` component:

| Route | Required Roles |
|-------|---------------|
| `/admin` | `admin`, `hr_manager` |
| `/employee/intake` | Any authenticated user |
| `/results` | Any authenticated user |

---

### 3. Create Employee Profile Page
A new page for employees to view/edit only their own profile.

**File**: `src/pages/MyProfile.tsx`

**Features**:
- Read-only view of their processed data from `employee_results`
- Ability to edit their own information
- No access to other employees' data

---

### 4. Create Admin User Management Page
A dedicated page for admins to create and manage HR Manager accounts.

**File**: `src/pages/admin/UserManagement.tsx`

**Features**:
- List of all users with their roles
- Form to invite/create new HR Manager accounts
- Ability to assign/change roles (admin-only)
- Cannot modify their own role (safety)

---

### 5. Update Navigation Component

Modify `src/components/Navigation.tsx` to show role-appropriate links:

| Role | Visible Links |
|------|---------------|
| Admin | Home, Admin Dashboard, User Management |
| HR Manager | Home, HR Dashboard |
| Employee | Home, My Profile |

---

### 6. Update Admin Dashboard Access

Modify `src/pages/AdminDashboard.tsx`:
- Rename to "HR Dashboard" (accessible by both admin and hr_manager)
- Add redirect logic for unauthorized access
- Add "Manage Users" button visible only to admins

---

### 7. Create Unauthorized Page
A simple page shown when users try to access pages they don't have permission for.

**File**: `src/pages/Unauthorized.tsx`

---

## Technical Details

### ProtectedRoute Component Structure
```text
+----------------------------------+
|         ProtectedRoute           |
+----------------------------------+
| Props:                           |
|   - allowedRoles: AppRole[]      |
|   - children: ReactNode          |
+----------------------------------+
| Logic:                           |
| 1. Use useAuth() hook            |
| 2. If loading -> show spinner    |
| 3. If no user -> redirect /auth  |
| 4. If role not allowed ->        |
|    redirect /unauthorized        |
| 5. Render children               |
+----------------------------------+
```

### Role Hierarchy
```text
+------------------+
|      Admin       |  -> Full access + user management
+------------------+
         |
         v
+------------------+
|   HR Manager     |  -> View/edit all employees
+------------------+
         |
         v
+------------------+
|    Employee      |  -> View/edit own profile only
+------------------+
```

### Updated Route Structure
```text
/                     -> Landing (public)
/auth                 -> Auth (public)
/my-profile           -> Employee's own profile (employee+)
/employee/intake      -> CV upload (authenticated)
/results              -> Will redirect based on role
/admin                -> HR Dashboard (hr_manager, admin)
/admin/users          -> User Management (admin only)
/unauthorized         -> Access denied page
```

---

## Files to Create
1. `src/components/ProtectedRoute.tsx` - Route guard component
2. `src/pages/MyProfile.tsx` - Employee self-service profile page
3. `src/pages/admin/UserManagement.tsx` - Admin user/role management
4. `src/pages/Unauthorized.tsx` - Access denied page

## Files to Modify
1. `src/App.tsx` - Add protected routes and new pages
2. `src/components/Navigation.tsx` - Role-based menu items
3. `src/pages/AdminDashboard.tsx` - Add role check and rename to HR Dashboard
4. `src/pages/Results.tsx` - Simplify to redirect based on role
5. `src/types/database.ts` - Ensure role types are complete

---

## Security Considerations
- All role checks happen server-side via RLS policies (already in place)
- Frontend guards are UX improvement, not security
- Admin cannot remove their own admin role
- New users automatically get `employee` role via database trigger
- HR Managers created by admins only (not self-signup)
