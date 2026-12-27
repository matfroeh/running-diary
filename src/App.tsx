import { createHashRouter, Navigate, RouterProvider } from "react-router";
import { mondayOf, today } from "./lib/dates";
import { BackupScreen } from "./screens/BackupScreen";
import { EditRunScreen } from "./screens/EditRunScreen";
import { RunScreen } from "./screens/RunScreen";
import { WeekScreen } from "./screens/WeekScreen";

const CurrentWeek = () => <Navigate to={`/week/${mondayOf(today())}`} replace />;

// Screens have addresses, so that the back button of the phone works
const router = createHashRouter([
  { path: "/", element: <CurrentWeek /> },
  { path: "/week/:monday", element: <WeekScreen /> },
  { path: "/run/:id", element: <RunScreen /> },
  { path: "/run/:id/edit", element: <EditRunScreen /> },
  { path: "/backup", element: <BackupScreen /> },
  { path: "*", element: <CurrentWeek /> },
]);

export const App = () => <RouterProvider router={router} />;
