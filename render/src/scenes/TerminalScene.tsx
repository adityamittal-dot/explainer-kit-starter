import React from 'react';
import { SceneRenderProps } from './SceneTypes';
import { UnknownScene } from './UnknownScene';

/** This scene kind is part of the full Explainer Kit. */
export const TerminalScene: React.FC<SceneRenderProps> = (props) => <UnknownScene {...props} />;
