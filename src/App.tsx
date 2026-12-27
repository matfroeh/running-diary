import { createHashRouter, Navigate, NavLink, Outlet, RouterProvider, ScrollRestoration, useLocation } from "react-router";
import { mondayOf, today } from "./lib/dates";
import { BackupScreen } from "./screens/BackupScreen";
import { BlockFormScreen } from "./screens/BlockFormScreen";
import { BlockScreen } from "./screens/BlockScreen";
import { BlocksScreen } from "./screens/BlocksScreen";
import { CorosScreen } from "./screens/CorosScreen";
import { EquipmentFormScreen } from "./screens/EquipmentFormScreen";
import { EquipmentScreen } from "./screens/EquipmentScreen";
import { MoreScreen } from "./screens/MoreScreen";
import { OverviewScreen } from "./screens/OverviewScreen";
import { RunFormScreen } from "./screens/RunFormScreen";
import { RunScreen } from "./screens/RunScreen";
import { WeekScreen } from "./screens/WeekScreen";
import { WorkoutTypeFormScreen } from "./screens/WorkoutTypeFormScreen";
import { WorkoutTypesScreen } from "./screens/WorkoutTypesScreen";
import { useSharedFiles } from "./useSharedFiles";

const CurrentWeek = () => <Navigate to={`/week/${mondayOf(today())}`} state={useLocation().state} replace />;

/** The main screens with the bar at the bottom. All others only have a back button. */
const Tabs = () => (
  <>
    <Outlet />
    <nav>
      <NavLink to="/week" replace>Week</NavLink>
      <NavLink to="/blocks" replace>Blocks</NavLink>
      <NavLink to="/overview" replace>Overview</NavLink>
      <NavLink to="/more" replace>More</NavLink>
    </nav>
  </>
);

function Root() {
  useSharedFiles();
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

// Screens have addresses, so that the back button of the phone works
const router = createHashRouter([
  {
    element: <Root />,
    children: [
      {
        element: <Tabs />,
        children: [
          { path: "/week", element: <CurrentWeek /> },
          { path: "/week/:monday", element: <WeekScreen /> },
          { path: "/blocks", element: <BlocksScreen /> },
          { path: "/overview", element: <OverviewScreen /> },
          { path: "/more", element: <MoreScreen /> },
        ],
      },
      { path: "/run/new", element: <RunFormScreen /> },
      { path: "/run/:id", element: <RunScreen /> },
      { path: "/run/:id/edit", element: <RunFormScreen /> },
      { path: "/block/new", element: <BlockFormScreen /> },
      { path: "/block/:id", element: <BlockScreen /> },
      { path: "/block/:id/edit", element: <BlockFormScreen /> },
      { path: "/equipment", element: <EquipmentScreen /> },
      { path: "/equipment/new", element: <EquipmentFormScreen /> },
      { path: "/equipment/:id", element: <EquipmentFormScreen /> },
      { path: "/types", element: <WorkoutTypesScreen /> },
      { path: "/types/new", element: <WorkoutTypeFormScreen /> },
      { path: "/types/:id", element: <WorkoutTypeFormScreen /> },
      { path: "/coros", element: <CorosScreen /> },
      { path: "/backup", element: <BackupScreen /> },
      { path: "*", element: <CurrentWeek /> },
    ],
  },
]);

export const App = () => <RouterProvider router={router} />;
