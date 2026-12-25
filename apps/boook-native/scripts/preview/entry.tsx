import { AppRegistry } from 'react-native';
import App from '../../App';

AppRegistry.registerComponent('boook', () => App);
AppRegistry.runApplication('boook', { rootTag: document.getElementById('root') as never, initialProps: {} });
