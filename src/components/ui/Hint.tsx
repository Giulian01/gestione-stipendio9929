import React, { useEffect, useState } from 'react';
import { isFirstUse, markSeen } from '../../utils/firstUse';

/** Spiegazione che compare solo la prima volta che si apre quel punto dell'app. */
export const Hint: React.FC<{ id: string; className?: string; children: React.ReactNode }> = ({
  id,
  className = '',
  children,
}) => {
  const [first] = useState(() => isFirstUse(id));
  useEffect(() => markSeen(id), [id]);
  return first ? <p className={`hint ${className}`}>{children}</p> : null;
};
