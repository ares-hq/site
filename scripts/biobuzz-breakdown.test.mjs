import test from 'node:test';
import assert from 'node:assert/strict';
import { bioBuzzBreakdown } from '../components/teamInfo/bioBuzzPoints.ts';

test('Tucson Qual 1 point details reconcile to the published subtotals', () => {
  const red = { autoPoints:28, autoLeavePoints:3, autoParkPoints:5, autoHivePoints:20, autoRobot1Leave:true, autoRobot2Leave:false, autoRobot1Park:true, autoRobot2Park:false, teleopPoints:0, teleopHivePoints:0, teleopHiveTips:0, teleopHivePollenNectar:0 };
  const blue = { autoPoints:16, autoLeavePoints:6, autoParkPoints:10, autoHivePoints:0, autoRobot1Leave:true, autoRobot2Leave:true, autoRobot1Park:true, autoRobot2Park:true, teleopPoints:56, teleopHivePoints:46, teleopHiveTips:2, teleopHivePollenNectar:3 };
  const [auto,driver] = bioBuzzBreakdown(red,blue);
  assert.deepEqual([auto.red,auto.blue,driver.red,driver.blue],[28,16,0,56]);
  assert.deepEqual(auto.children[0].children.map(r=>[r.red,r.blue]),[[3,3],[0,3]]);
  assert.deepEqual(driver.children[0].children.map(r=>[r.red,r.blue]),[[0,40],[0,6]]);
});

test('awarded penalties belong to the opponent of the committing side; incomplete or inconsistent detail remains missing', () => {
  const red = { foulPointsCommitted:25, majorFouls:1, minorFouls:1, autoLeavePoints:0, autoRobot1Leave:false };
  const blue = { foulPointsCommitted:0, majorFouls:0, minorFouls:0, autoLeavePoints:0, autoRobot1Leave:true, autoRobot2Leave:false };
  const [auto,,penalty] = bioBuzzBreakdown(red,blue);
  assert.deepEqual([penalty.red,penalty.blue],[0,25]);
  assert.deepEqual(penalty.children.map(r=>[r.red,r.blue]),[[0,20],[0,5]]);
  assert.deepEqual(auto.children[0].children.map(r=>[r.red,r.blue]),[[null,null],[null,null]]);
  assert.equal(bioBuzzBreakdown({},{}).flatMap(r=>[r.red,r.blue]).every(v=>v===null),true);
});
