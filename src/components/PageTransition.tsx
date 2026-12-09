import { motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';

/**
 * Wraps route children with a subtle fade + slide-up transition.
 * Keyed by pathname so it re-runs on navigation.
 */
const PageTransition = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();
  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};

export default PageTransition;
