import { registerRootComponent } from 'expo';
import App from './App';
import { keepRunning } from './src/report';

keepRunning();
registerRootComponent(App);
