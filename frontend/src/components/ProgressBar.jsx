import React from 'react';

const ProgressBar = ({ progress }) => {
  if (!progress) return null;

  const { percentage, speed, eta, status } = progress;
  
  const isCompleted = status === 'completed';
  const displayPercentage = isCompleted ? 100 : percentage || 0;

  return (
    <div className="progress-container">
      <div className="progress-header">
        <span>{isCompleted ? 'Download Complete!' : 'Downloading...'}</span>
        <span>{displayPercentage}%</span>
      </div>
      
      <div className="progress-track">
        <div 
          className="progress-fill" 
          style={{ width: `${displayPercentage}%`, backgroundColor: isCompleted ? 'var(--success-color)' : '' }}
        ></div>
      </div>
      
      {!isCompleted && (
        <div className="progress-stats">
          <span>Speed: {speed || '0.00MiB/s'}</span>
          <span>ETA: {eta || '00:00'}</span>
        </div>
      )}
    </div>
  );
};

export default ProgressBar;
