import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProjectProvider } from './context/ProjectContext';
import Home from './pages/Home';
import Questions from './pages/Questions';
import Review from './pages/Review';
import Templates from './pages/Templates';
import Confirmation from './pages/Confirmation';
import Admin from './pages/Admin';

export default function App() {
  return (
    <ProjectProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/questions" element={<Questions />} />
          <Route path="/review" element={<Review />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/confirmation" element={<Confirmation />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/submissions" element={<Admin />} />
          <Route path="/admin/submissions/:referenceId" element={<Admin />} />
          <Route path="/admin/recent" element={<Admin />} />
          <Route path="/admin/settings" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ProjectProvider>
  );
}
